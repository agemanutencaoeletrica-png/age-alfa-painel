# Tom de voz dos vídeos narrados (dono, 12/12/2026)

Mesmo tratamento em todos os vídeos "Como usar". Cada frase é gravada num arquivo (celular, ventilador desligado) e tratada assim:

1. **Redução de ruído** (`denoise.py`, subtração espectral): aprende o ruído de fundo nos quadros mais quietos do próprio arquivo
   (alpha 2,2 / beta 0,06; para gravações com ventilador, alpha 3,0 / beta 0,01).
2. **ffmpeg**: `highpass=f=85,lowpass=f=9500`, corte do silêncio do começo e do fim (`silenceremove`, -36 dB, 0,15 s),
   `rubberband=pitch=0.9` (voz ~2 semitons mais grave), EQ (+3 dB em 140 Hz, +2,5 dB em 3,2 kHz, -2 dB em 250 Hz),
   `acompressor=threshold=-26dB:ratio=3:attack=5:release=150:makeup=1`, `loudnorm=I=-16:TP=-1.5:LRA=5`,
   entrada de 0,04 s e saída de 0,15 s (`afade`).
3. **Montagem**: cada frase começa no trecho da tela correspondente (voz entra 0,15 s depois; nas 4 primeiras frases 0,8 s);
   se a fala é mais longa que o trecho, o último quadro fica parado (`tpad=stop_mode=clone`). Saída: H.264 + AAC estéreo 128 kbps.
4. Nome de arquivo novo a cada versão (o celular guarda o vídeo antigo). A legenda (`videos.js` e `apresentacao.html`) segue os tempos da montagem.

Ao gravar: uma frase por arquivo, na ordem, ventilador desligado, sem repetir frases.
