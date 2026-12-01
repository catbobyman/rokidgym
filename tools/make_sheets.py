"""动作源视频 -> 绿色胶囊小人雪碧图(单行 16 帧)。姿态用 MediaPipe 提, 人物程序绘制, 无需抠图。
用法: python -I make_sheets.py <源视频目录> <输出assets目录> <模型.task>
"""
import json, os, sys, cv2, numpy as np, mediapipe as mp
from PIL import Image, ImageDraw
from mediapipe.tasks import python as mpp
from mediapipe.tasks.python import vision

W, H, FRAMES, SS = 200, 200, 16, 2
GREEN, LIMBS = (64, 255, 94), [(11, 12), (11, 13), (13, 15), (12, 14), (14, 16), (23, 24), (23, 25), (25, 27),
                               (24, 26), (26, 28), (27, 31), (28, 32)]
MOVES = {x["slug"]: (x["name"], x["part"], x["level"], x["cue"])
         for x in json.load(open(os.path.join(os.path.dirname(__file__), "mapping.json"), encoding="utf-8"))}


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
    """膝角+肘角+髋高的自相关找周期。关节角信号比坐标离散度稳得多。返回周期帧数(找不到就整段)。"""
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
        lag = lo + int(np.argmax(ac[lo:hi]))
        # 真周期的 lag/2 处不应也是峰(排除半周期/倍周期)
        if ac[lag] > best_score and (lag % 2 or ac[lag // 2] < ac[lag] * 0.85):
            best_lag, best_score = lag, ac[lag]
    return best_lag or n


def draw(j):
    im = Image.new("RGB", (W * SS, H * SS), (0, 0, 0))
    d = ImageDraw.Draw(im)
    q = j * SS

    def seg(a, b, wid=9):
        d.line([tuple(q[a]), tuple(q[b])], fill=GREEN, width=wid * SS)
        for p in (a, b):
            x, y = q[p]; r = wid / 2 * SS
            d.ellipse([x - r, y - r, x + r, y + r], fill=GREEN)

    for a, b in LIMBS:
        seg(a, b)
    ns, hp = (q[11] + q[12]) / 2, (q[23] + q[24]) / 2
    d.line([tuple(ns), tuple(hp)], fill=GREEN, width=9 * SS)
    hc = ns + (q[0] - ns) * 0.5
    d.line([tuple(ns), tuple(hc)], fill=GREEN, width=9 * SS)
    r = 9 * SS
    d.ellipse([hc[0] - r, hc[1] - r, hc[0] + r, hc[1] + r], fill=GREEN)
    return im.resize((W, H), Image.LANCZOS)


def sheet(path, det, out):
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
    xs = np.linspace(0, T - 1, FRAMES).astype(int)
    img = Image.new("RGB", (W * FRAMES, H), (0, 0, 0))
    for k, i in enumerate(xs):
        img.paste(draw(seg[i]), (k * W, 0))
    # 侧躺/俯卧姿态(包围盒明显宽大于高)骨架 2D 不直观, 判定为不可动画
    animatable = (seg[:, :, 0].max() - seg[:, :, 0].min()) < (seg[:, :, 1].max() - seg[:, :, 1].min()) * 1.3
    if animatable:
        img.save(out)
    return T, animatable


if __name__ == "__main__":
    src, out, model = sys.argv[1], sys.argv[2], sys.argv[3]
    FORCE = "--force" in sys.argv
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else None
    if only:
        MOVES = {k: v for k, v in MOVES.items() if k in only}; FORCE = True
    os.makedirs(out, exist_ok=True)
    det = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
        base_options=mpp.BaseOptions(model_asset_buffer=open(model, "rb").read()),
        running_mode=vision.RunningMode.IMAGE, num_poses=1))
    data = []
    for slug, (name, part, level, cue) in MOVES.items():
        p = os.path.join(src, slug + ".mp4")
        if not os.path.exists(p):
            print("缺源:", slug); continue
        if os.path.exists(os.path.join(out, slug + ".png")) and not FORCE:
            fps = cv2.VideoCapture(p).get(cv2.CAP_PROP_FPS) or 30
            data.append({"slug": slug, "name": name, "part": part, "level": level, "cue": cue,
                         "frames": FRAMES, "cellW": W, "cellH": H, "cycleMs": 1000, "hasSprite": True})
            print(f"{name:<10} {slug:<34} 已存在, 跳过"); continue
        fps = cv2.VideoCapture(p).get(cv2.CAP_PROP_FPS) or 30
        try:
            T, ok = sheet(p, det, os.path.join(out, slug + ".png"))
        except Exception as e:
            print(f"{name:<10} {slug:<34} 失败: {str(e)[:40]}"); continue
        cycleMs = int(round(T / fps * 1000 / 100.0) * 100) or 1000
        data.append({"slug": slug, "name": name, "part": part, "level": level, "cue": cue,
                     "frames": FRAMES if ok else 0, "cellW": W, "cellH": H,
                     "cycleMs": cycleMs, "hasSprite": ok})
        print(f"RESULT {T} {ok} {fps:.0f}")
        print(f"{name:<10} {slug:<34} 周期{T:>3}帧 {cycleMs}ms {'动画' if ok else '文字'}", file=sys.stderr)
    json.dump(data, open(os.path.join(out, "moves.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("done", len(data))
