# Sonora

Transmita o áudio do Linux ou Windows para um celular na mesma rede local. O PC executa o aplicativo Electron; o celular abre o receptor pelo QR code e toca em **Ouvir**. A transmissão usa WebRTC e mantém as configurações de Opus e latência do projeto original.

## Sobre a criação

O Sonora nasceu de uma ideia de Adrian Ariel, que definiu a proposta, apresentou a estrutura inicial do projeto e orientou as decisões, incluindo o uso de Electron. O código e a interface foram desenvolvidos com auxílio de inteligência artificial, em um processo de programação assistida por IA (vibe coding).

## Linux x86-64

Em Ubuntu 22.04+ ou Debian 12+ com PulseAudio ou PipeWire e pipewire-pulse, baixe o instalador com curl. Ele verifica o SHA-256 do pacote antes de chamar o apt.

```sh
curl -fL https://raw.githubusercontent.com/adrian-ariel/Sonora/v1.0.1-linux/instalar-linux.sh -o instalar-linux.sh && sh instalar-linux.sh
```

Também é possível baixar o [.deb na release](https://github.com/adrian-ariel/Sonora/releases/tag/v1.0.1-linux) e executar `sudo apt install ./Sonora-linux-x86_64.deb` na pasta do download. Abra **Sonora** no menu de aplicativos. Para remover, use `sudo apt remove sonora-local-audio`.

Para usar a AppImage da mesma release, instale FUSE 2 e as ferramentas `pactl` e `parec` (pulseaudio-utils 15+). Execute `chmod +x Sonora-linux-x86_64.AppImage` e depois `./Sonora-linux-x86_64.AppImage`. Se a distribuição bloquear o sandbox do Electron, prefira o .deb. Para remover a AppImage, apague o arquivo.

Escolha a saída de áudio antes de compartilhar. O Sonora usa o monitor dessa saída, incluindo notificações. Para mudar de saída, feche e reabra o Sonora. Se a captura falhar, confira `pactl get-default-sink` e `pactl list short sources` (procure o nome da saída seguido de `.monitor`).

Para compilar os dois pacotes no Linux, use Node.js 24, `npm ci`, `node --test` e `npm run dist:linux`. Os arquivos ficam em `dist/`.

## Usar

1. Abra o Sonora no Linux ou Windows.
2. Conecte o PC e o celular à mesma rede. Leia o QR code com a câmera do celular e abra o link.
3. No celular, toque em **Ouvir**. No PC, clique em **Compartilhar áudio**.
4. Para encerrar, feche o aplicativo.

O Windows pode pedir permissão no firewall. Algumas redes isolam dispositivos; VPNs e interfaces de rede virtuais também podem interferir na escolha do endereço. O aplicativo escolhe um endereço IPv4 disponível.

O código de sessão muda quando o aplicativo reinicia e deve ser tratado como um convite privado. O servidor funciona por HTTP na rede local: o WebRTC criptografa o transporte de áudio, mas o convite e a sinalização não são protegidos contra alguém que monitore a rede. Use uma rede confiável. Há apenas um receptor por sessão. Não há login nem confirmação de pareamento.

## Desenvolvimento

Requer Node.js e npm. Execute `npm ci` e `npm start`. No Windows, `npm run dist` gera um instalador NSIS em `dist/`. O instalador não é assinado digitalmente; o Windows pode exibir um aviso. A geração do instalador não publica automaticamente uma release.

O compartilhamento de áudio do sistema usa loopback do Electron no Windows. O servidor e as telas originais permanecem no histórico Git; a aplicação atual requer as dependências do npm.
