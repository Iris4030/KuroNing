# KuroCat 清爽Q版男生皮肤包（含手绘双臂 + 捂眼防偷窥图）

## 文件清单
- `notail_idle.png` / `notail_blink.png` / `notail_shy.png` / `notail_happy2.png`：4 张透明底无手臂表情图（`448 × 556`）。
- `notail_privacy.png`：单独绘制的双手捂眼防偷窥差分图（`448 × 556`）。
- `arm_left.png` / `arm_right.png`：手绘左右手臂透明底贴图（带袖褶、袖口与手指）。

## 用法
1. 将 4 张 `notail_*.png` 放入你 Fork 仓库的 `src/assets/dafeiyu/` 目录覆盖同名文件。
2. 将 `arm_left.png`、`arm_right.png` 和 `notail_privacy.png` 也放入 `src/assets/dafeiyu/`，在 `src/dafeiyuRenderer.ts` 中分别用于打字贴图和 `privacyMode` 捂眼状态即可。
