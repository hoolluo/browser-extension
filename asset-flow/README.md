> **当前采用名称：AssetFlow**
>
> 扩展名称、界面标题与 Chrome 应用商店名称统一使用首字母大写的 **AssetFlow**；项目文件夹（仓库）名使用小写英文连字符形式 `asset-flow`。

这个工具我建议保留 **AssetFlow**，这个名称比较合适。它不只是路径生成器，还涉及版本号获取、路径规则配置、多 CDN 地址转换，属于一个轻量级的前端静态资源路径管理工具。

## **一、插件名称**

# **AssetFlow**

**静态资源路径生成器**

Configure Once. Generate Anywhere.

**英文全称**

Static Asset Path & CDN Generator

**中文名称**

静态资源本地路径与 CDN 链接生成器

## **二、功能说明**

# AssetFlow – 静态资源路径与 CDN 链接生成器

**统一管理静态资源路径，快速生成多环境资源地址。**

AssetFlow 是一款面向前端开发人员的静态资源路径生成工具，支持自动获取项目版本号，并根据默认或自定义的资源路径规则，快速生成本地 S3 存储路径及 Cloudflare CDN 链接。

无需手动拼接路径或反复修改资源地址，只需配置版本号和资源目录，即可一键生成所需的静态资源链接。

### 核心功能

**1. 自动获取版本号**\
快速获取项目当前版本号，用于生成带版本标识的静态资源路径。

**2. 灵活配置资源路径**\
支持使用默认路径或自定义路径，分别配置以下资源目录：

- JS 文件路径
- CSS 文件路径
- 图标资源路径
- Layui 资源路径

**3. 多平台路径生成**\
根据统一的资源路径配置，自动生成不同平台的资源地址：

- Amazon S3 存储路径
- Cloudflare CDN 加速链接

**4. 自定义路径规则**\
支持调整资源目录及路径规则，适应不同项目和部署环境的资源组织方式。

**5. 快速复制**\
生成结果集中展示，支持一键复制对应资源路径，减少重复操作。

### 适用场景

- 前端项目静态资源路径配置。
- S3 与 Cloudflare CDN 地址快速转换。
- 多项目、多版本静态资源地址生成。
- 日常开发、测试及生产环境资源路径管理。

**AssetFlow — One Config. Multiple Paths.**

## **三、Chrome 商店短描述**

自动获取项目版本号，根据默认或自定义的 JS、CSS、图标及 Layui 路径规则，快速生成 Amazon S3 和 Cloudflare CDN 静态资源链接。

**英文版：**

Generate static asset paths for Amazon S3 and Cloudflare CDN. Retrieve project versions and configure custom JS, CSS, icon, and Layui directories.

## **四、功能关键词**

| 分类       | 英文关键词                     |
| -------- | ------------------------- |
| 版本管理     | Version Detection         |
| 路径配置     | Custom Path Configuration |
| JS 资源    | JavaScript Assets         |
| CSS 资源   | CSS Assets                |
| 图标资源     | Icon Assets               |
| Layui 资源 | Layui Assets              |
| S3 地址    | Amazon S3 Paths           |
| CDN 地址   | Cloudflare CDN URLs       |
| 快速操作     | One-click Copy            |

## **五、三个插件的统一命名体系**

目前这三个工具已经可以形成一个比较完整的浏览器效率工具系列：

**LinkPilot**

链接提取与批量打开

Link Extractor

**TextPilot**

网页文本批量提取与导出

Web Text Extractor

**AssetFlow**

静态资源路径与 CDN 链接生成

Static Asset Path Generator

**我的建议：** 三个插件保持各自独立的产品名称，不必强行统一为 Pilot 后缀。LinkPilot、TextPilot 偏向浏览器信息采集，AssetFlow 偏向开发者工具，名称风格一致但又保留各自的产品个性。