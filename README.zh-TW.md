# GitGauntlet（繁體中文）

**把公開 GitHub repo 變成可玩的地城。** 輸入 `owner/repo`：
檔案是待回收的寶物（最多 12）、open issues 是敵人（最多 8）、
最新 30 筆有效 commit（valid commits，重複 SHA 只算一次）是否填滿第一頁決定攻擊力。收集地城內全部寶物、
關閉抽樣的 issue、從出口逃出（issue 未完整載入時通關會標示 partial）。

▶ 立即遊玩：https://nowpa.github.io/gitgauntlet/（Pages 追蹤最新 main，可能含未發布變更）
分享地城：https://nowpa.github.io/gitgauntlet/?repo=torvalds%2Flinux

一個 HTML 檔，無 build、無帳號、無相依套件。點擊棋盤後用方向鍵/WASD
移動；觸控可按住方向鈕或在棋盤左右滑。撞敵人攻擊，存活敵人會反擊；
標籤含 `bug`/`security`/`critical` 的 issue 血量較高（`not a bug`、`bug-free`、`anti-bug`、`non-critical` 等否定標籤不加血）。每座地城在版面與
戰鬥上都保證可通關。僅支援公開 repo，未登入 GitHub API 限 60 次/小時/IP
（每座地城約 4–6 次）。完整說明、限制與競品比較見 [README.md](README.md)。

本機遊玩：`git clone https://github.com/nowpa/gitgauntlet.git` 後開啟
`index.html`；測試：`node --test`（Node 20/22）。
授權 MIT，見 [LICENSE](LICENSE)；安全政策見 [SECURITY.md](SECURITY.md)；
無障礙說明見 [README.md 的 Accessibility 一節](README.md#accessibility)（真實螢幕閱讀器／觸控／列印尚未驗證，不宣稱已驗）。
GitGauntlet 與 GitHub/Git/Atari 無關聯；AI 輔助開發；無 telemetry。

同作者其他專案：[CapOrClean](https://github.com/nowpa/cap-or-clean) ·
[TriggerKiln](https://github.com/nowpa/triggerkiln) ·
[RepoFresco](https://github.com/nowpa/repofresco)。
