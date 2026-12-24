# 界面字体

这里的 woff2 由[霞鹜新晰黑（LXGW Neo XiHei）](https://github.com/lxgw/LxgwNeoXiHei)拆分、精简而来，按许可要求改了名字，叫 Yizhi UI Sans。它和原字体一样，按 [IPA Font License 1.0](IPA.txt) 授权。

## 换回原字体

1. 到 https://github.com/lxgw/LxgwNeoXiHei/releases 下载原字体的 ttf，放进这个文件夹，命名为 `original.ttf`。
2. 把 `font.css` 的内容整个换成：

```css
@font-face{font-family:Neo;src:url(original.ttf) format('truetype');font-display:swap}
```
