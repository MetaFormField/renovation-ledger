# 装修小账本

手机端装修预算清单，支持多账本、阶段预算、报价比选、商品照片和 Excel 导入导出。

## 运行与部署

源码和静态资源都在 dist，无需编译。运行 `python3 -m http.server 8080 --directory dist` 后打开 http://localhost:8080 。

在 Cloudflare Pages 连接 GitHub 仓库，项目名填 `zhuangxiu-mff`，生产分支选 `main`，框架选 None，构建命令留空，输出目录填 `dist`。

## 数据迁移

数据存放在当前浏览器的本地存储和 IndexedDB 中。更换网址、设备或浏览器前，在设置中逐本保存 JSON 备份。在新网址为每份备份单独建立账本，再分别恢复并核对金额和照片。请勿将个人备份提交到公开仓库。

ExcelJS 的许可证见 dist/exceljs-LICENSE.txt。
