# VVX Browser(Beta)
Инструкиця по скачиванию

## Скачать
| Система | Скачать |
|---|---|
| **Windows** | [VVX-Browser.exe](https://github.com/Dersco69/vvx-browser/releases/latest/download/VVX-Browser.exe) |
| **Linux (любой)** | [VVX-Browser.AppImage](https://github.com/Dersco69/vvx-browser/releases/latest/download/VVX-Browser.AppImage) |
| **Ubuntu, Debian и похожие** | [VVX-Browser.deb](https://github.com/Dersco69/vvx-browser/releases/latest/download/VVX-Browser.deb) |

## Windows
Скачай .exe и запусти. Если Windows предупредит, нажми **Подробнее → Выполнить в любом случае**.

## Linux, любой дистрибутив
```bash
curl -fsSL https://vvx.pythonanywhere.com/install.sh | sh
```

## Arch Linux, CachyOS, Manjaro
```bash
sudo pacman -S --needed fuse2 && mkdir -p ~/.local/bin && curl -fL https://github.com/Dersco69/vvx-browser/releases/latest/download/VVX-Browser.AppImage -o ~/.local/bin/vvx-browser && chmod +x ~/.local/bin/vvx-browser && vvx-browser
```

## Ubuntu, Debian, Mint, Pop!_OS
```bash
curl -fL https://github.com/Dersco69/vvx-browser/releases/latest/download/VVX-Browser.deb -o /tmp/vvx-browser.deb && sudo apt install -y /tmp/vvx-browser.deb
```

Это приложение использует electron (сайт виде приложения)
поэтому советуем если у вас мало гб оперативки или слабое устройство то не ставьте галочку на быстрый запуск(работа в фоне)
