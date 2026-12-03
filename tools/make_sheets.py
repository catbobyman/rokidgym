"""动作源视频 -> 绿色人形雪碧图(单行 16 帧)。姿态用 MediaPipe 提, 人物程序绘制, 无需抠图。
用法: python -I tools/make_sheets.py <源视频目录> <输出assets目录> <模型.task> [--only a,b] [--force] [--reextract]

分两步，中间有缓存（tools/poses/<动作>.json，存归一化以后的 16 帧关键点）：
  1) 提姿态：要源视频和模型，慢，躺地动作偶尔会卡，所以每个动作的缓存只做一次。
  2) 画：只读缓存，几秒。换小人的样式只动第 2 步，不用再找源视频。
  --force      已有的图也重画（读缓存）
  --reextract  不信缓存，重新从源视频提姿态
  --only a,b   只处理这几个动作；moves.json 里别的动作原样保留
"""
import json, os, sys, cv2, numpy as np, mediapipe as mp
from PIL import Image, ImageDraw
from mediapipe.tasks import python as mpp
from mediapipe.tasks.python import vision

W, H, FRAMES, SS = 200, 200, 16, 2
GREEN, FAR = (64, 255, 94), (44, 178, 66)      # 近侧的肢体全亮，远侧的七成：侧面看时两条腿、两条臂不会粘成一团
HERE = os.path.dirname(os.path.abspath(__file__))
POSES = os.path.join(HERE, "poses")
MOVES = {x["slug"]: (x["name"], x["part"], x["level"], x["cue"])
         for x in json.load(open(os.path.join(HERE, "mapping.json"), encoding="utf-8"))}


def extract(path, det):
    cap = cv2.VideoCapture(path)
    P = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        h, w = f.shape[:2]
        r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB,
                                data=np.ascontiguousarray(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))))
        P.append([[p.x * w, p.y * h] for p in r.pose_landmarks[0]] if r.pose_landmarks else [[np.nan] * 2] * 33)
    cap.release()
    return np.array(P, float)


def smooth(P):
    t = np.arange(len(P))
    for j in range(33):
        for k in (0, 1):
            s, ok = P[:, j, k].copy(), ~np.isnan(P[:, j, k])
            if ok.sum() >= 2:
                s[~ok] = np.interp(t[~ok], t[ok], s[ok])
            else:
                s[:] = 0
            P[:, j, k] = np.convolve(np.pad(s, 2, mode="edge"), np.ones(5) / 5, "valid")
    return P


def _angle(a, b, c):
    v1, v2 = a - b, c - b
    cos = (v1 * v2).sum(1) / (np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1) + 1e-6)
    return np.arccos(np.clip(cos, -1, 1))


def period(P):
    """膝角+肘角+髋高的自相关找周期。关节角信号比坐标离散度稳得多。返回周期帧数(找不到就整段)。
    相关最强的那一拍可能是好几拍的整数倍（原地冲刺就曾把五拍当成一拍，动作慢了五倍）：
    一个峰如果是更小的峰的整数倍，而且那个小峰也不弱，那它就是「几拍一次」，不要它。"""
    n = len(P)
    knee = (_angle(P[:, 23], P[:, 25], P[:, 27]) + _angle(P[:, 24], P[:, 26], P[:, 28])) / 2
    elbow = (_angle(P[:, 11], P[:, 13], P[:, 15]) + _angle(P[:, 12], P[:, 14], P[:, 16])) / 2
    hipY = (P[:, 23, 1] + P[:, 24, 1]) / 2
    best_lag, best_score = None, 0.15
    for sig in (knee, elbow, hipY):
        d = sig - sig.mean()
        if d.std() < 1e-3:
            continue
        ac = np.correlate(d, d, "full")[n - 1:]
        ac = ac / (ac[0] + 1e-9)
        lo, hi = max(6, n // 12), max(10, n // 2)
        if hi <= lo:
            continue
        peaks = [l for l in range(lo, hi) if ac[l] > ac[l - 1] and ac[l] >= ac[l + 1]]
        for lag in peaks:
            multiple = any(abs(lag / q - round(lag / q)) < 0.06 and lag // q >= 2 and ac[q] >= ac[lag] * 0.85 for q in peaks if q < lag)
            if not multiple and ac[lag] > best_score:
                best_lag, best_score = lag, ac[lag]
    return best_lag or n


def poses(path, det):
    """从源视频提出一个周期的动作，归一化到 200×200 的画布里，取 16 帧。返回 (16 帧关键点, 周期帧数, 能不能动画)。"""
    P = smooth(extract(path, det))
    T = period(P)
    seg = P[:T] if T < len(P) else P
    # 用整段动作的全身包围盒居中缩放：站立/地面/前倾姿态都成立
    cx = (seg[:, :, 0].min() + seg[:, :, 0].max()) / 2
    cy = (seg[:, :, 1].min() + seg[:, :, 1].max()) / 2
    span = max(seg[:, :, 0].max() - seg[:, :, 0].min(), seg[:, :, 1].max() - seg[:, :, 1].min()) or 1
    seg = (seg - [cx, cy]) * ((H * 0.84) / span)
    seg[:, :, 0] += W / 2
    seg[:, :, 1] += H / 2
    # 侧躺/俯卧姿态(包围盒明显宽大于高)在 2D 里不直观, 判定为不可动画
    animatable = (seg[:, :, 0].max() - seg[:, :, 0].min()) < (seg[:, :, 1].max() - seg[:, :, 1].min()) * 1.3
    return seg[np.linspace(0, T - 1, FRAMES).astype(int)], int(T), bool(animatable)   # 转成普通类型才能存成 JSON


def draw(j):
    """画一个有身体的人：头、脖子、躯干，粗细有别的四肢，手和脚。所有粗细按躯干长(肩线到髋线)的比例定，
    不受镜头远近和角度影响。先画远侧的肢体，再画躯干，最后画近侧的肢体和头。"""
    im = Image.new("RGB", (W * SS, H * SS), (0, 0, 0))
    d = ImageDraw.Draw(im)
    q = j * SS
    mid = lambda *idx: np.mean([q[i] for i in idx], axis=0)          # 几个关键点的中心
    u = np.linalg.norm(mid(11, 12) - mid(23, 24)) or 1               # 躯干长

    def limb(a, b, ra, rb, color):                                   # 两头粗细不同的圆头线段
        a, b = np.array(a, float), np.array(b, float)
        v = b - a; L = np.linalg.norm(v) or 1; n = np.array([-v[1], v[0]]) / L
        d.polygon([tuple(a + n * ra), tuple(b + n * rb), tuple(b - n * rb), tuple(a - n * ra)], fill=color)
        for p, r in ((a, ra), (b, rb)):
            d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=color)

    def arm(s, e, w, hand, color):
        limb(q[s], q[e], u * 0.100, u * 0.082, color)                # 上臂
        limb(q[e], q[w], u * 0.080, u * 0.058, color)                # 前臂
        hc = mid(w, hand)
        r = u * 0.075
        d.ellipse([hc[0] - r, hc[1] - r, hc[0] + r, hc[1] + r], fill=color)

    def leg(h, k, a, heel, toe, color):
        limb(q[h], q[k], u * 0.150, u * 0.105, color)                # 大腿
        limb(q[k], q[a], u * 0.110, u * 0.062, color)                # 小腿
        limb(q[heel], q[toe], u * 0.050, u * 0.062, color)           # 脚

    arm(12, 14, 16, 20, FAR); leg(24, 26, 28, 30, 32, FAR)           # 远侧

    top, bot = mid(11, 12), mid(23, 24)                              # 躯干：肩线到髋线，中间收一点腰
    ax = bot - top; L = np.linalg.norm(ax) or 1; n = np.array([-ax[1], ax[0]]) / L
    ws = np.linalg.norm(q[11] - q[12]) / 2 + u * 0.11
    wh = max(np.linalg.norm(q[23] - q[24]) / 2 + u * 0.12, u * 0.30)
    bot = bot + ax / L * u * 0.05                                    # 髋线往下让一点给骨盆
    wai = top + (bot - top) * 0.45
    ww = (ws + wh) / 2 * 0.92
    pts = [top + n * ws, wai + n * ww, bot + n * wh, bot - n * wh, wai - n * ww, top - n * ws]
    d.polygon([tuple(p) for p in pts], fill=GREEN)
    d.line([tuple(p) for p in pts] + [tuple(pts[0])], fill=GREEN, width=int(u * 0.07 * 2))   # 棱角抹圆

    arm(11, 13, 15, 19, GREEN); leg(23, 25, 27, 29, 31, GREEN)       # 近侧

    hc = mid(7, 8)                                                   # 头：两只耳朵的中心
    limb(top, hc, u * 0.075, u * 0.085, GREEN)                       # 脖子
    r = u * 0.215
    d.ellipse([hc[0] - r, hc[1] - r, hc[0] + r, hc[1] + r], fill=GREEN)
    return im.resize((W, H), Image.LANCZOS)


def sheet(slug, path, det, out, use_cache):
    """一个动作：拿到 16 帧关键点（读缓存或现提），画成一张雪碧图。返回 (能不能动画, 周期帧数)。"""
    cache = os.path.join(POSES, slug + ".json")
    if use_cache and os.path.exists(cache):
        c = json.load(open(cache, encoding="utf-8"))
        frames, T, ok = np.array(c["frames"]), c["period"], c["animatable"]
    else:
        frames, T, ok = poses(path, det)
        os.makedirs(POSES, exist_ok=True)
        json.dump({"period": T, "animatable": ok, "frames": np.round(frames, 2).tolist()}, open(cache, "w"), indent=0)
    if ok:
        img = Image.new("RGB", (W * FRAMES, H), (0, 0, 0))
        for k in range(FRAMES):
            img.paste(draw(frames[k]), (k * W, 0))
        img.save(os.path.join(out, slug + ".png"))
    return ok, T


if __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else None
    FORCE, REEXTRACT = "--force" in sys.argv or bool(only), "--reextract" in sys.argv
    os.makedirs(out, exist_ok=True)
    mj = os.path.join(out, "moves.json")
    old = {m["slug"]: m for m in json.load(open(mj, encoding="utf-8"))} if os.path.exists(mj) else {}
    todo = [s for s in MOVES if (not only or s in only) and os.path.exists(os.path.join(src, s + ".mp4"))
            and (FORCE or not os.path.exists(os.path.join(out, s + ".png")))]
    # 只有真的要从源视频提姿态时才加载模型（只换画法的时候不用）
    det = None
    if REEXTRACT or any(not os.path.exists(os.path.join(POSES, s + ".json")) for s in todo):
        det = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
            base_options=mpp.BaseOptions(model_asset_buffer=open(sys.argv[3], "rb").read()),
            running_mode=vision.RunningMode.IMAGE, num_poses=1))
    for slug in MOVES:
        if not only or slug in only:
            if not os.path.exists(os.path.join(src, slug + ".mp4")):
                print("缺源:", slug)
            elif slug not in todo:
                print(f"{MOVES[slug][0]:<10} {slug:<34} 已存在, 跳过")
    for slug in todo:
        name, part, level, cue = MOVES[slug]
        p = os.path.join(src, slug + ".mp4")
        fps = cv2.VideoCapture(p).get(cv2.CAP_PROP_FPS) or 30
        try:
            ok, T = sheet(slug, p, det, out, not REEXTRACT)
        except Exception as e:
            print(f"{name:<10} {slug:<34} 失败: {str(e)[:40]}"); continue
        prev = old.get(slug) or {}
        # 抽帧和播放用同一个周期，动画的速度才和源视频里一样
        cycleMs = int(round(T / fps * 1000 / 100.0) * 100) or 1000
        ok = prev.get("hasSprite", ok)                               # 能不能动画以原来的记录为准（那是逐个看过的决定）
        if prev.get("cycleMs") and abs(prev["cycleMs"] - cycleMs) >= 200:
            print(f"  注意：{slug} 的周期从 {prev['cycleMs']}ms 变成 {cycleMs}ms，对着源视频核一下节奏")
        old[slug] = {"slug": slug, "name": name, "part": part, "level": level, "cue": cue,
                     "frames": FRAMES if ok else 0, "cellW": W, "cellH": H, "cycleMs": cycleMs, "hasSprite": ok}
        print(f"{name:<10} {slug:<34} {'动画' if ok else '文字'} 周期 {T} 帧 {cycleMs}ms")
    data = [old[k] for k in MOVES if k in old]                        # 没处理的动作沿用 moves.json 里原来的记录
    json.dump(data, open(mj, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("done", len(data))
