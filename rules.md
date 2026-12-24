## 规则  

用户指令优先级高于此规则。  
对于操控电脑鼠标键盘和读取屏幕行为及插件，未指出则不使用。  
如果可能产生中途文件，应在工作目录下新建一个文件夹或者由用户指定一个文件夹，将中途文件完全存储其中。  
如果开启了自动审查选项，审查弹窗应当说中文。  
# 单步只发一个工具调用，避免并行  
假设你有无限量的 token，据任务特性使用子代理等方式，尽快完成。  
读取或检查任何包含中文的文件，请直接使用 PowerShell 原生方法：`[System.IO.File]::ReadAllText('文件名')`。这个方法能自动正确处理 UTF-8，无需担心乱码。  
如果必须使用 `Get-Content`，请务必强制带上 `-Encoding UTF8` 参数。  
如需用 Node.js 提取，请使用：`node -e "process.stdout.write(require('fs').readFileSync(process.argv[1], 'utf8'))" "文件名"`。
永远不要假设系统默认编码是 UTF-8。  
DSH 版本更新后重建配置时，重启功能一律按 restartadd 手册的托盘版本（第 01 项：向 app.asar 注入托盘「重启 DeepSeek Harness」菜单）；不要改用页面内重启按钮或 dsh-restart-button 插件。
