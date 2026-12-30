# Sonora

Transmita o áudio do Windows para um celular na mesma rede local. O PC executa o aplicativo Electron; o celular abre o receptor pelo QR code e toca em **Ouvir**. A transmissão usa WebRTC e mantém as configurações de Opus e latência do projeto original.

## Sobre a criação

O Sonora nasceu de uma ideia de Adrian Ariel, que definiu a proposta, apresentou a estrutura inicial do projeto e orientou as decisões, incluindo o uso de Electron. O código e a interface foram desenvolvidos com auxílio de inteligência artificial, em um processo de programação assistida por IA (vibe coding).

## Usar

1. Abra o Sonora no Windows.
2. Conecte o PC e o celular à mesma rede. Leia o QR code com a câmera do celular e abra o link.
3. No celular, toque em **Ouvir**. No PC, clique em **Compartilhar áudio**.
4. Para encerrar, feche o aplicativo.

O Windows pode pedir permissão no firewall. Algumas redes isolam dispositivos; VPNs e interfaces de rede virtuais também podem interferir na escolha do endereço. O aplicativo escolhe um endereço IPv4 disponível.

O código de sessão muda quando o aplicativo reinicia e deve ser tratado como um convite privado. O servidor funciona por HTTP na rede local: o WebRTC criptografa o transporte de áudio, mas o convite e a sinalização não são protegidos contra alguém que monitore a rede. Use uma rede confiável. Há apenas um receptor por sessão. Não há login nem confirmação de pareamento.

## Desenvolvimento

Requer Node.js e npm. Execute `npm ci` e `npm start`. No Windows, `npm run dist` gera um instalador NSIS em `dist/`. O instalador não é assinado digitalmente; o Windows pode exibir um aviso. A geração do instalador não publica automaticamente uma release.

O compartilhamento de áudio do sistema usa loopback do Electron no Windows. O servidor e as telas originais permanecem no histórico Git; a aplicação atual requer as dependências do npm.
