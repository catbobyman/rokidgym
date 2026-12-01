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
MOVES = {
    "cardio-jumping-jacks": ("开合跳", "全身", "入门", "落地轻，手臂过头"),
    "bodyweight-squat": ("徒手深蹲", "腿", "入门", "膝盖与脚尖同向，起身夹臀"),
    "incline-push-up": ("上斜俯卧撑", "胸", "入门", "身体一条直线，肘约45度"),
    "forward-arm-circle": ("手臂画圈", "肩", "入门", "肩放松不耸，小圈向前"),
    "crunches": ("卷腹", "腹", "入门", "下背贴地，卷起肩胛"),
    "cardio-sprint-in-place": ("原地高抬腿", "全身", "中等", "膝盖冲髋高，前脚掌落地"),
    "forward-lunges": ("前箭步蹲", "腿", "中等", "躯干竖直，后膝轻触地"),
    "bodyweight-knee-push-ups": ("跪姿俯卧撑", "胸", "中等", "核心收紧，肘贴身"),
    "forearm-plank": ("平板支撑", "腹", "中等", "夹臀收腹，不塌腰"),
    "jump-squats": ("深蹲跳", "腿", "进阶", "落地缓冲，膝盖跟脚尖"),
}
# 周期检测不稳的动作手动指定(源视频帧数); None=用自动检测
PERIOD = {"cardio-jumping-jacks": 56, "bodyweight-squat": 110, "incline-push-up": 115,
          "forward-arm-circle": 48, "crunches": 101, "cardio-sprint-in-place": 32,
          "forward-lunges": 130, "bodyweight-knee-push-ups": 124, "forearm-plank": 60, "jump-squats": 110}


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


def period(P, override=None):
    """用腕/踝离散度的自相关找动作周期, 返回周期帧数(找不到就整段)。"""
    n = len(P)
    if override and override < n:
        return override
    sig = np.abs(P[:, 15, 0] - P[:, 16, 0]) + np.abs(P[:, 27, 0] - P[:, 28, 0]) + np.abs(P[:, 15, 1] - P[:, 16, 1])
    d = sig - sig.mean()
    ac = np.correlate(d, d, "full")[n - 1:]
    lo, hi = max(6, n // 12), max(10, n // 2)
    if hi <= lo:
        return n
    lag = lo + int(np.argmax(ac[lo:hi]))
    return lag if ac[lag] > 0.2 * ac[0] else n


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
    T = period(P, PERIOD.get(os.path.basename(path)[:-4]))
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
    img.save(out)
    return T


if __name__ == "__main__":
    src, out, model = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(out, exist_ok=True)
    det = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
        base_options=mpp.BaseOptions(model_asset_buffer=open(model, "rb").read()),
        running_mode=vision.RunningMode.IMAGE, num_poses=1))
    data = []
    for slug, (name, part, level, cue) in MOVES.items():
        p = os.path.join(src, slug + ".mp4")
        if not os.path.exists(p):
            print("缺源:", slug); continue
        T = sheet(p, det, os.path.join(out, slug + ".png"))
        data.append({"slug": slug, "name": name, "part": part, "level": level, "cue": cue,
                     "frames": FRAMES, "cellW": W, "cellH": H, "period": int(T)})
        print(f"{name:<8} {slug:<30} 周期{T:>3}帧 ok")
    json.dump(data, open(os.path.join(out, "moves.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("done", len(data))
