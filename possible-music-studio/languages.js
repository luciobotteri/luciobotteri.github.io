'use strict';
const languages={it:'Italiano',en:'English',fr:'Français',es:'Español',zh:'简体中文',ja:'日本語',ko:'한국어',de:'Deutsch'};
let lang='it';
const words={};
function dictionary(rows){
 for(const line of rows.trim().split('\n')){
  const [key,...cells]=line.split('|');
  if(cells.length!==8||cells.includes('')||words[key])throw Error(key);
  words[key]=cells;
 }
}
function tr(key,...args){
 const cell=words[key]?.[Object.keys(languages).indexOf(lang)];
 if(!cell)throw Error('Missing translation '+key);
 return cell.replace(/@(\d)/g,(_,n)=>args[n]);
}
dictionary(`
siteDescription|Crea suoni nel browser con Possible Music Studio. Collega oscillatori, filtri ed effetti, osserva la forma d’onda in tempo reale e salva le tue sessioni.|Make sounds in your browser with Possible Music Studio. Connect oscillators, filters and effects, watch the waveform in real time and save your sessions.|Créez des sons dans votre navigateur avec Possible Music Studio. Reliez oscillateurs, filtres et effets, observez la forme d’onde en temps réel et enregistrez vos sessions.|Crea sonidos en el navegador con Possible Music Studio. Conecta osciladores, filtros y efectos, observa la forma de onda en tiempo real y guarda tus sesiones.|在浏览器中使用 Possible Music Studio 创作声音。连接振荡器、滤波器和效果器，实时查看波形并保存会话。|Possible Music Studio でブラウザ上の音作りを楽しめます。オシレーターやフィルター、エフェクトをつなぎ、波形をリアルタイムで確認してセッションを保存できます。|브라우저에서 Possible Music Studio로 소리를 만들어 보세요. 오실레이터와 필터, 이펙트를 연결하고 파형을 실시간으로 확인한 뒤 세션을 저장하세요.|Erzeuge Klänge im Browser mit Possible Music Studio. Verbinde Oszillatoren, Filter und Effekte, betrachte die Wellenform in Echtzeit und speichere deine Sessions.
app|Sintetizzatore modulare|Modular synthesizer|Synthétiseur modulaire|Sintetizador modular|模块化合成器|モジュラーシンセサイザー|모듈러 신시사이저|Modularer Synthesizer
desk|Banco|Studio|Atelier|Estudio|工作台|スタジオ|작업대|Studio
store|Shop|Shop|Boutique|Tienda|商店|ショップ|상점|Shop
shelf|Armadio|Cabinet|Armoire|Armario|乐器柜|楽器棚|보관함|Schrank
language|Lingua|Language|Langue|Idioma|语言|言語|언어|Sprache
cash|Saldo virtuale|Virtual balance|Solde virtuel|Saldo virtual|虚拟余额|仮想残高|가상 잔액|Virtuelles Guthaben
light|Tema chiaro|Light mode|Mode clair|Modo claro|浅色模式|ライトモード|라이트 모드|Heller Modus
dark|Tema scuro|Dark mode|Mode sombre|Modo oscuro|深色模式|ダークモード|다크 모드|Dunkler Modus
start|Attiva audio|Start audio|Activer le son|Activar audio|开启声音|音を出す|소리 켜기|Ton an
stop|Ferma audio|Stop audio|Couper le son|Detener audio|停止声音|音を止める|소리 끄기|Ton aus
more|Ingrandisci|Zoom in|Zoom avant|Acercar|放大|拡大|확대|Vergrößern
less|Riduci|Zoom out|Zoom arrière|Alejar|缩小|縮小|축소|Verkleinern
fit|Inquadra tutti i moduli|Fit all modules|Afficher tous les modules|Ver todos los módulos|显示所有模块|すべてのモジュールを表示|모든 모듈 보기|Alle Module einpassen
help|Come si usa Possible Music Studio|Using Possible Music Studio|Utiliser Possible Music Studio|Cómo usar Possible Music Studio|如何使用 Possible Music Studio|Possible Music Studio の使い方|Possible Music Studio 사용법|Possible Music Studio verwenden
empty|Il banco è libero|Your studio is empty|L’atelier est vide|El estudio está vacío|工作台为空|スタジオは空です|작업대가 비어 있습니다|Das Studio ist leer
choose|Scegli uno strumento dall’armadio o dallo shop.|Pick a module from the cabinet or shop.|Choisissez un module dans l’armoire ou la boutique.|Elige un módulo del armario o de la tienda.|从乐器柜或商店选择模块。|楽器棚かショップからモジュールを選んでください。|보관함이나 상점에서 모듈을 선택하세요.|Wähle ein Modul aus dem Schrank oder Shop.
open|Apri armadio|Open cabinet|Ouvrir l’armoire|Abrir armario|打开乐器柜|楽器棚を開く|보관함 열기|Schrank öffnen
nostore|Salvataggio locale non disponibile.|Local storage unavailable.|Enregistrement local indisponible.|Guardado local no disponible.|无法在本地保存。|ローカル保存ができません。|로컬 저장을 사용할 수 없습니다.|Lokales Speichern nicht verfügbar.
noout|Collega un segnale all’uscita audio.|Connect a signal to the audio output.|Reliez un signal à la sortie audio.|Conecta una señal a la salida de audio.|请将信号连接到音频输出。|音声出力に信号を接続してください。|오디오 출력에 신호를 연결하세요.|Verbinde ein Signal mit dem Audioausgang.
noaudio|Impossibile avviare l’audio.|Could not start audio.|Impossible de démarrer le son.|No se pudo iniciar el audio.|无法启动音频。|音声を開始できません。|오디오를 시작할 수 없습니다.|Der Ton konnte nicht gestartet werden.
nopreview|Attiva l’audio per vedere la traccia.|Start audio to see the signal.|Activez le son pour voir le signal.|Activa el audio para ver la señal.|开启声音以查看信号。|音声をオンにすると信号が表示されます。|소리를 켜서 신호를 확인하세요.|Schalte den Ton ein, um das Signal zu sehen.
all|Tutti|All|Tous|Todos|全部|すべて|전체|Alle
generators|Generatori|Generators|Générateurs|Generadores|生成器|ジェネレーター|생성기|Generatoren
noteTools|Note e sequenze|Notes & sequences|Notes et séquences|Notas y secuencias|音符与序列|ノートとシーケンス|음표 및 시퀀스|Noten und Sequenzen
source|Sorgenti sonore|Sound sources|Sources sonores|Fuentes de sonido|声源|音源|음원|Klangquellen
modulators|Modulazione|Modulation|Modulation|Modulación|调制|モジュレーション|모듈레이션|Modulation
beat|Ritmo e batteria|Rhythm & drums|Rythme et batterie|Ritmo y batería|节奏与鼓|リズムとドラム|리듬 및 드럼|Rhythmus und Drums
filters|Filtri|Filters|Filtres|Filtros|滤波器|フィルター|필터|Filter
fx|Effetti|Effects|Effets|Efectos|效果器|エフェクト|이펙트|Effekte
utility|Mix e analisi|Mix & analysis|Mixage et analyse|Mezcla y análisis|混音与分析|ミックス・解析|믹싱 및 분석|Mix und Analyse
search|Cerca strumenti|Search modules|Rechercher un module|Buscar módulos|搜索模块|モジュールを検索|모듈 검색|Module suchen
none|Nessun risultato|No results|Aucun résultat|Sin resultados|无结果|該当なし|검색 결과 없음|Keine Treffer
purchases|Gli acquisti vanno nell’armadio.|Purchases go to your cabinet.|Vos achats vont dans l’armoire.|Las compras van al armario.|购买的模块会放入乐器柜。|購入したモジュールは楽器棚に入ります。|구매한 모듈은 보관함에 저장됩니다.|Käufe landen im Schrank.
half|Rivendita al 50% del prezzo d’acquisto.|Resell for half the purchase price.|Revente à 50 % du prix d’achat.|Reventa al 50 % del precio de compra.|可按购买价的 50% 出售。|購入価格の半額で売却できます。|구매가의 50%로 되팔 수 있습니다.|Verkauf zum halben Kaufpreis.
buy|Acquista|Buy|Acheter|Comprar|购买|購入|구매|Kaufen
sell|Rivendi|Sell|Revendre|Vender|出售|売却|판매|Verkaufen
put|Riponi|Store|Ranger|Guardar|收起|収納|보관|Einlagern
add|Sul banco|Add to studio|Installer|Al estudio|放到工作台|配置|배치|Ins Studio
on|Sul banco|In studio|Dans l’atelier|En el estudio|使用中|使用中|사용 중|Im Studio
off|Riposto|Stored|Rangé|Guardado|已收起|収納中|보관 중|Eingelagert
nothing|L’armadio è vuoto.|The cabinet is empty.|L’armoire est vide.|El armario está vacío.|乐器柜为空。|楽器棚は空です。|보관함이 비어 있습니다.|Der Schrank ist leer.
bought|Acquisto di @0 completato. Lo strumento è nell’armadio.|Purchased for @0. Your module is in the cabinet.|Achat de @0 effectué. Le module est dans l’armoire.|Compra de @0 realizada. El módulo está en el armario.|已花费 @0 购买，模块已放入乐器柜。|@0 で購入し、楽器棚に収納しました。|@0에 구매해 보관함에 넣었습니다.|Für @0 gekauft. Das Modul ist im Schrank.
stay|Resta nello shop|Keep shopping|Continuer mes achats|Seguir comprando|继续购物|買い物を続ける|계속 쇼핑|Weiter einkaufen
placed|@0 riposto nell’armadio.|@0 stored in the cabinet.|@0 rangé dans l’armoire.|Se guardó @0 en el armario.|已将@0放入乐器柜。|@0 を楽器棚に収納しました。|@0 보관 완료.|@0 ist im Schrank.
sale|Rivendere @0?|Sell @0?|Revendre @0 ?|¿Vender @0?|出售@0？|@0 を売却しますか？|@0 판매하시겠습니까?|@0 verkaufen?
refund|Riceverai @0. Nuovo saldo di @1.|You’ll receive @0. New balance of @1.|Vous recevrez @0. Nouveau solde de @1.|Recibirás @0. Nuevo saldo de @1.|你将获得 @0，余额将为 @1。|@0 を受け取り、残高は @1 になります。|@0을 받으면 잔액은 @1입니다.|Du erhältst @0. Neues Guthaben von @1.
disconnect|I cavi collegati verranno rimossi.|Connected cables will be removed.|Les câbles reliés seront retirés.|Se quitarán los cables conectados.|将移除已连接的线缆。|接続したケーブルは外れます。|연결된 케이블이 제거됩니다.|Angeschlossene Kabel werden entfernt.
sold|Vendita completata. Saldo di @0.|Sold. Balance of @0.|Vente effectuée. Solde de @0.|Vendido. Saldo de @0.|出售成功。余额为 @0。|売却しました。残高は @0 です。|판매 완료. 잔액 @0.|Verkauft. Guthaben von @0.
cancel|Annulla|Cancel|Annuler|Cancelar|取消|キャンセル|취소|Abbrechen
close|Chiudi|Close|Fermer|Cerrar|关闭|閉じる|닫기|Schließen
apply|Applica|Apply|Appliquer|Aplicar|应用|適用|적용|Anwenden
done|Fine|Done|Terminer|Listo|完成|完了|완료|Fertig
edit|Modifica|Edit|Modifier|Editar|编辑|編集|편집|Bearbeiten
manage|Gestisci|Manage|Gérer|Gestionar|管理|管理|관리|Verwalten
inputs|Ingressi|Inputs|Entrées|Entradas|输入数|入力数|입력 수|Eingänge
channel|Canale|Channel|Canal|Canal|通道|チャンネル|채널|Kanal
send|Uscita|Output|Sortie|Salida|输出|出力|출력|Ausgang
in|Ingresso|Input|Entrée|Entrada|输入|入力|입력|Eingang
time|Tempo per divisione|Time per division|Temps par division|Tiempo por división|每格时间|時間軸|눈금당 시간|Zeit pro Teilung
scale|Ampiezza|Amplitude|Amplitude|Amplitud|振幅|振幅|진폭|Amplitude
free|Libero|Free|Libre|Libre|空闲|未接続|미연결|Frei
sum|Somma|Sum|Somme|Suma|总和|合計|합계|Summe
wave|Forma d’onda|Waveform|Forme d’onde|Forma de onda|波形|波形|파형|Wellenform
curve|Risposta del filtro|Filter response|Réponse du filtre|Respuesta del filtro|滤波器响应|フィルター特性|필터 응답|Filterkurve
mod|Modulazione|Modulation|Modulation|Modulación|调制|変調|변조|Modulation
link|Collegamento|Connection|Connexion|Conexión|连接|接続|연결|Verbindung
depth|Intensità|Depth|Intensité|Intensidad|深度|深さ|깊이|Tiefe
cut|Scollega|Disconnect|Débrancher|Desconectar|断开|切断|연결 해제|Trennen
ports|Collega una porta|Connect a port|Relier un port|Conectar un puerto|连接端口|端子を接続|포트 연결|Anschluss verbinden
links|Cavi collegati|Connected cables|Câbles branchés|Cables conectados|已连接的线缆|接続済みのケーブル|연결된 케이블|Verbundene Kabel
inputHint|Scegli un ingresso o una porta tratteggiata per modulare.|Choose an input or a dashed modulation port.|Choisissez une entrée ou un port de modulation en pointillé.|Elige una entrada o un puerto de modulación punteado.|选择输入端或虚线调制端口。|入力端子か点線の変調端子を選んでください。|입력 또는 점선 변조 포트를 선택하세요.|Wähle einen Eingang oder einen gestrichelten Modulationsanschluss.
outputHint|Scegli l’uscita di un altro strumento.|Choose another module’s output.|Choisissez la sortie d’un autre module.|Elige la salida de otro módulo.|选择另一个模块的输出端。|別のモジュールの出力を選んでください。|다른 모듈의 출력을 선택하세요.|Wähle den Ausgang eines anderen Moduls.
wrong|Collega un’uscita a un ingresso.|Connect an output to an input.|Reliez une sortie à une entrée.|Conecta una salida a una entrada.|请将输出端连接到输入端。|出力と入力を接続してください。|출력을 입력에 연결하세요.|Verbinde einen Ausgang mit einem Eingang.
cycle|Questo cavo creerebbe un ciclo di retroazione.|This cable would create feedback.|Ce câble créerait une boucle de rétroaction.|El cable crearía un bucle de realimentación.|此连接会形成反馈回路。|フィードバックループが発生します。|피드백 루프가 생깁니다.|Dieses Kabel würde eine Rückkopplung erzeugen.
connected|Collegamento creato.|Connected.|Connexion établie.|Conectado.|已连接。|接続しました。|연결되었습니다.|Verbunden.
range|Inserisci un valore tra @0 e @1.|Enter a value between @0 and @1.|Saisissez une valeur entre @0 et @1.|Introduce un valor entre @0 y @1.|输入 @0 到 @1 之间的值。|@0 ～ @1 の値を入力してください。|@0~@1 사이의 값을 입력하세요.|Gib einen Wert zwischen @0 und @1 ein.
sine|Sinusoidale|Sine|Sinusoïdale|Sinusoidal|正弦波|正弦波|사인파|Sinus
triangle|Triangolare|Triangle|Triangulaire|Triangular|三角波|三角波|삼각파|Dreieck
square|Quadra|Square|Carrée|Cuadrada|方波|矩形波|사각파|Rechteck
sawtooth|Dente di sega|Sawtooth|Dent de scie|Diente de sierra|锯齿波|のこぎり波|톱니파|Sägezahn
`);
dictionary(`
freq|Frequenza|Frequency|Fréquence|Frecuencia|频率|周波数|주파수|Frequenz
short|Freq.|Freq.|Fréq.|Frec.|频率|周波数|주파수|Freq.
level|Livello|Level|Niveau|Nivel|电平|レベル|레벨|Pegel
volume|Volume|Volume|Volume|Volumen|音量|音量|음량|Lautstärke
cutoff|Taglio|Cutoff|Coupure|Corte|截止频率|カットオフ|컷오프|Grenzfreq.
res|Risonanza|Resonance|Résonance|Resonancia|共振|共鳴|공진|Resonanz
rate|Velocità|Rate|Vitesse|Velocidad|速率|速度|속도|Tempo
spread|Scarto|Detune|Désaccord|Desafinación|失谐|デチューン|디튠|Verstimmung
index|Indice FM|FM index|Indice FM|Índice FM|调频指数|FM 指数|FM 지수|FM-Index
tempo|Tempo|Tempo|Tempo|Tempo|速度|テンポ|템포|Tempo
step|Passo|Step|Pas|Paso|步|ステップ|스텝|Schritt
center|Centro|Center|Centre|Centro|中心|中心|중심|Mitte
boost|Guadagno|Gain|Gain|Ganancia|增益|ゲイン|게인|Gain
wet|Effetto|Wet|Effet|Efecto|湿声|効果音|효과음|Effekt
delay|Ritardo|Time|Durée|Tiempo|延迟|遅延|지연|Dauer
size|Durata|Length|Durée|Duración|时长|長さ|길이|Dauer
drive|Spinta|Drive|Saturation|Impulso|驱动|ドライブ|드라이브|Antrieb
bits|Bit|Bits|Bits|Bits|位深|ビット|비트|Bits
threshold|Soglia|Threshold|Seuil|Umbral|阈值|しきい値|임계값|Schwelle
ratio|Rapporto|Ratio|Rapport|Relación|比率|比率|비율|Verhältnis
pan|Posizione|Pan|Panoramique|Panorama|声像|パン|팬|Panorama
release|Rilascio|Release|Relâchement|Liberación|释放|リリース|릴리즈|Freigabe
osc|Oscillatore|Oscillator|Oscillateur|Oscilador|振荡器|オシレーター|오실레이터|Oszillator
mix|Mixer|Mixer|Mixeur|Mezclador|混音器|ミキサー|믹서|Mischpult
filter|Passabasso|Low-pass|Passe-bas|Paso bajo|低通滤波器|ローパス|저역 통과|Tiefpass
scope|Oscilloscopio|Oscilloscope|Oscilloscope|Osciloscopio|示波器|オシロスコープ|오실로스코프|Oszilloskop
out|Uscita audio|Audio output|Sortie audio|Salida de audio|音频输出|音声出力|오디오 출력|Audioausgang
lfo|Oscillatore LFO|Low-frequency oscillator|Oscillateur basse fréquence|Oscilador de baja frecuencia|低频振荡器|低周波発振器|저주파 발진기|Niederfrequenzoszillator
white|Rumore bianco|White noise|Bruit blanc|Ruido blanco|白噪声|ホワイトノイズ|백색 잡음|Weißes Rauschen
pink|Rumore rosa|Pink noise|Bruit rose|Ruido rosa|粉红噪声|ピンクノイズ|핑크 노이즈|Rosa Rauschen
brown|Rumore marrone|Brown noise|Bruit brun|Ruido marrón|棕色噪声|ブラウンノイズ|브라운 노이즈|Braunes Rauschen
unison|Unisono|Unison|Unisson|Unísono|齐奏|ユニゾン|유니즌|Unisono
fm|Sintetizzatore FM|FM synth|Synthétiseur FM|Sintetizador FM|调频合成器|FM シンセ|FM 신시사이저|FM-Synthesizer
organ|Organo|Organ|Orgue|Órgano|风琴|オルガン|오르간|Orgel
bass|Basso analogico|Analog bass|Basse analogique|Bajo analógico|模拟贝斯|アナログベース|아날로그 베이스|Analogbass
pad|Accordo sospeso|Suspended chord|Accord suspendu|Acorde suspendido|挂留和弦|サスコード|서스펜디드 코드|Sus-Akkord
arp|Arpeggiatore|Arpeggiator|Arpégiateur|Arpegiador|琶音器|アルペジエーター|아르페지에이터|Arpeggiator
kick|Grancassa|Kick drum|Grosse caisse|Bombo|底鼓|キック|킥 드럼|Bassdrum
snare|Rullante|Snare|Caisse claire|Caja|军鼓|スネア|스네어|Snare
hat|Charleston|Hi-hat|Charleston|Charles|踩镲|ハイハット|하이햇|Hi-Hat
clap|Battito di mani|Handclap|Claquement de mains|Palmas|拍手|ハンドクラップ|손뼉|Händeklatschen
tom|Tom|Tom|Tom|Tom|通鼓|タム|탐 드럼|Tom
bell|Campanaccio|Cowbell|Cloche|Cencerro|牛铃|カウベル|카우벨|Kuhglocke
high|Passaalto|High-pass|Passe-haut|Paso alto|高通滤波器|ハイパス|고역 통과|Hochpass
band|Passabanda|Band-pass|Passe-bande|Paso banda|带通滤波器|バンドパス|대역 통과|Bandpass
notch|Elimina banda|Notch filter|Coupe-bande|Rechazo de banda|陷波滤波器|ノッチフィルター|노치 필터|Bandsperre
allpass|Passatutto|All-pass|Passe-tout|Paso todo|全通滤波器|オールパス|전역 통과|Allpass
peak|EQ parametrico|Parametric EQ|Égaliseur paramétrique|EQ paramétrico|参数均衡器|パラメトリック EQ|파라메트릭 EQ|Parametrischer EQ
loweq|EQ bassi|Low shelf|Égaliseur de graves|EQ de graves|低架均衡器|ローシェルフ|저역 셸프|Tiefenregler
higheq|EQ alti|High shelf|Égaliseur d’aigus|EQ de agudos|高架均衡器|ハイシェルフ|고역 셸프|Höhenregler
echo|Eco|Echo|Écho|Eco|回声|エコー|에코|Echo
slap|Ritardo singolo|Single delay|Retard simple|Retardo simple|单次延迟|シングルディレイ|단일 딜레이|Einfaches Delay
verb|Riverbero|Reverb|Réverbération|Reverberación|混响|リバーブ|리버브|Hall
chorus|Chorus|Chorus|Chorus|Coro|合唱|コーラス|코러스|Chorus
flanger|Flanger|Flanger|Flanger|Flanger|镶边|フランジャー|플랜저|Flanger
phaser|Phaser|Phaser|Phaser|Desfasador|移相|フェイザー|페이저|Phaser
tremolo|Tremolo|Tremolo|Trémolo|Trémolo|颤音|トレモロ|트레몰로|Tremolo
vibrato|Vibrato|Vibrato|Vibrato|Vibrato|颤频|ビブラート|비브라토|Vibrato
autopan|Pan automatico|Auto-pan|Panoramique auto|Paneo automático|自动声像|オートパン|오토 팬|Auto-Pan
ring|Modulatore ad anello|Ring modulator|Modulateur en anneau|Modulador en anillo|环形调制器|リングモジュレーター|링 변조기|Ringmodulator
saturate|Saturazione|Saturation|Saturation|Saturación|饱和|サチュレーション|새추레이션|Sättigung
fuzz|Fuzz|Fuzz|Fuzz|Fuzz|法兹失真|ファズ|퍼즈|Fuzz
crush|Riduttore di bit|Bitcrusher|Réducteur de bits|Reductor de bits|位深压缩器|ビットクラッシャー|비트크러셔|Bitcrusher
compress|Compressore|Compressor|Compresseur|Compresor|压缩器|コンプレッサー|컴프레서|Kompressor
limit|Limitatore|Limiter|Limiteur|Limitador|限制器|リミッター|리미터|Limiter
gain|Amplificatore|Amplifier|Amplificateur|Amplificador|放大器|アンプ|증폭기|Verstärker
stereo|Pan stereo|Stereo pan|Panoramique stéréo|Panorámica estéreo|立体声声像|ステレオパン|스테레오 팬|Stereopanorama
invert|Invertitore di polarità|Polarity inverter|Inverseur de polarité|Inversor de polaridad|极性反转器|極性反転|극성 반전|Polaritätsumkehr
spectrum|Analizzatore di spettro|Spectrum analyzer|Analyseur de spectre|Analizador de espectro|频谱分析仪|スペクトラム解析|스펙트럼 분석기|Spektrumanalysator
`);

dictionary(`
desc_mix|Scegli da 2 a 12 ingressi con livelli indipendenti.|Choose 2 to 12 inputs with individual levels.|De 2 à 12 entrées à niveaux indépendants.|Elige de 2 a 12 entradas con niveles independientes.|选择 2 至 12 路输入，独立调节各路电平。|2～12 入力の音量を個別に調整。|2~12개 입력의 레벨을 개별 조절합니다.|2 bis 12 Eingänge mit eigenen Pegelreglern.
desc_osc|Quattro forme d’onda con frequenza regolabile.|Four waveforms with adjustable frequency.|Quatre formes d’onde à fréquence réglable.|Cuatro formas de onda con frecuencia ajustable.|四种波形，频率可调。|周波数を調整できる 4 種類の波形。|주파수를 조절하는 4가지 파형.|Vier Wellenformen mit einstellbarer Frequenz.
desc_filter|Attenua le frequenze sopra il taglio.|Attenuates frequencies above the cutoff.|Atténue les fréquences au-dessus de la coupure.|Atenúa las frecuencias por encima del corte.|衰减截止频率以上的信号。|カットオフより高い音を減衰。|차단 주파수 위의 소리를 줄입니다.|Dämpft Frequenzen oberhalb der Grenzfrequenz.
desc_scope|Osserva la forma d’onda in tempo reale.|See the waveform in real time.|Visualisez la forme d’onde en temps réel.|Visualiza la forma de onda en tiempo real.|实时查看波形。|波形をリアルタイムで表示。|실시간으로 파형을 확인합니다.|Zeigt die Wellenform in Echtzeit.
desc_out|Invia il segnale alle cuffie o agli altoparlanti.|Send sound to headphones or speakers.|Envoyez le son au casque ou aux enceintes.|Envía la señal a auriculares o altavoces.|将声音送到耳机或扬声器。|ヘッドホンやスピーカーへ出力。|헤드폰이나 스피커로 소리를 보냅니다.|Gibt Ton über Kopfhörer oder Lautsprecher aus.
desc_lfo|Modula un parametro con un’onda lenta.|Modulate a control with a slow wave.|Modulez un paramètre avec une onde lente.|Modula un control con una onda lenta.|用低频波调制参数。|低周波でパラメーターを変調。|느린 파형으로 값을 변조합니다.|Moduliert einen Parameter mit einer langsamen Welle.
desc_unison|Tre onde a dente di sega leggermente scordate.|Three slightly detuned sawtooth waves.|Trois dents de scie légèrement désaccordées.|Tres ondas de sierra algo desafinadas.|三个轻微失谐的锯齿波。|少しずつ音程をずらした 3 つののこぎり波。|미세하게 어긋난 톱니파 세 개.|Drei leicht verstimmte Sägezahnwellen.
desc_fm|Da un tono puro a timbri metallici.|From pure tones to metallic timbres.|Du son pur au timbre métallique.|De tonos puros a timbres metálicos.|从纯音到金属音色。|純音から金属的な音色まで。|순음에서 금속성 음색까지.|Von reinen bis zu metallischen Klängen.
desc_organ|Somma sei armoniche per un suono pieno.|Blend six harmonics for a full tone.|Six harmoniques pour un son ample.|Seis armónicos para un sonido pleno.|叠加六个谐波，音色饱满。|6 つの倍音を重ねた厚みのある音。|배음 여섯 개를 섞은 풍성한 소리.|Sechs Obertöne für einen vollen Klang.
desc_bass|Un’onda a dente di sega con un’ottava grave.|Sawtooth with a lower octave.|Dent de scie avec une octave grave.|Possible Music Studio de sierra con una octava inferior.|锯齿波叠加低八度。|のこぎり波に低いオクターブを追加。|톱니파에 한 옥타브 낮은 소리를 더합니다.|Sägezahn mit tieferer Oktave.
desc_pad|Quattro voci su un accordo di quarta sospesa.|Four voices playing a sus4 chord.|Quatre voix sur un accord de quarte suspendue.|Cuatro voces en un acorde de cuarta suspendida.|四声部挂四和弦。|4 声のサスフォーコード。|4성부 서스포 코드.|Vier Stimmen auf einem Sus4-Akkord.
desc_white|Energia uniforme per frequenza.|Equal power per hertz.|Énergie uniforme par hertz.|Energía uniforme por hercio.|每赫兹功率相同。|周波数あたりのパワーが均一。|주파수당 에너지가 균일합니다.|Gleiche Leistung pro Hertz.
desc_pink|Rumore bilanciato per ottava.|Balanced noise across octaves.|Bruit équilibré par octave.|Ruido equilibrado por octava.|每个八度的能量均衡。|オクターブごとに均等なノイズ。|옥타브마다 균형 잡힌 잡음.|Ausgewogenes Rauschen pro Oktave.
desc_brown|Rumore profondo, ricco di bassi.|Deep noise with strong bass.|Bruit profond, riche en graves.|Ruido profundo con graves intensos.|低频丰富的深沉噪声。|低音の強い深いノイズ。|저음이 풍부한 깊은 잡음.|Tiefes, bassbetontes Rauschen.
desc_arp|Sequenza di otto note in La minore.|Eight-note sequence in A minor.|Huit notes en la mineur.|Ocho notas en la menor.|A 小调八音序列。|イ短調の 8 音シーケンス。|가단조 8음 시퀀스.|Acht Noten in a-Moll.
desc_high|Attenua le frequenze basse.|Reduce low frequencies.|Atténue les graves.|Atenúa las frecuencias bajas.|衰减低频。|低域を減衰。|저음을 줄입니다.|Schwächt tiefe Frequenzen ab.
desc_band|Isola una banda di frequenze.|Isolate a band of frequencies.|Isole une bande de fréquences.|Aísla una banda de frecuencias.|提取一个频段。|特定の周波数帯を抽出。|특정 주파수 대역만 통과시킵니다.|Isoliert einen Frequenzbereich.
desc_notch|Rimuovi una frequenza indesiderata.|Cut an unwanted frequency.|Retirez une fréquence gênante.|Elimina una frecuencia no deseada.|去除不需要的频率。|不要な周波数を除去。|원치 않는 주파수를 제거합니다.|Entfernt eine störende Frequenz.
desc_allpass|Sposta la fase mantenendo i livelli.|Shift phase without changing levels.|Décale la phase à niveau constant.|Cambia la fase sin alterar los niveles.|改变相位，保持电平。|音量を保ったまま位相を変更。|레벨을 유지하며 위상을 바꿉니다.|Ändert die Phase bei gleichem Pegel.
desc_spectrum|Visualizza le frequenze da 20 Hz a 20 kHz.|View frequencies from 20 Hz to 20 kHz.|Visualisez les fréquences de 20 Hz à 20 kHz.|Muestra frecuencias de 20 Hz a 20 kHz.|显示 20 Hz 到 20 kHz 的频谱。|20 Hz ～ 20 kHz の周波数を表示。|20 Hz~20 kHz 주파수를 표시합니다.|Zeigt Frequenzen von 20 Hz bis 20 kHz.
rhythm|Sequenza programmabile a 8 passi.|Programmable 8-step rhythm.|Rythme programmable à 8 pas.|Ritmo programable de 8 pasos.|可编程八步节奏。|8 ステップのリズムを編集。|8단계 리듬을 편집할 수 있습니다.|Programmierbarer Rhythmus mit 8 Schritten.
h1|Premi Attiva audio per ascoltare. Escape ferma il suono. A riposo il grafico mostra un’anteprima.|Press Start audio to listen. Escape stops sound. When stopped, the graph shows a preview.|Activez le son pour écouter. Échap coupe le son. À l’arrêt, le graphique affiche un aperçu.|Pulsa Activar audio para escuchar. Escape detiene el sonido. En pausa se muestra una vista previa.|点击开启声音收听，按 Esc 停止。静音时显示预览。|「音を出す」で再生し、Esc で停止します。停止中はプレビューが表示されます。|소리 켜기를 누르고 Esc로 멈춥니다. 정지 시 미리보기가 표시됩니다.|Mit „Ton an“ starten, mit Esc stoppen. Im Ruhezustand erscheint eine Vorschau.
h2|Trascina le manopole in verticale o premi il valore per modificarlo. Nei moduli ritmici attiva i passi da 1 a 8.|Drag knobs vertically or click a value to edit it. Toggle steps 1–8 on rhythm modules.|Glissez les boutons verticalement ou cliquez sur une valeur. Activez les pas 1 à 8 des modules rythmiques.|Arrastra los mandos en vertical o pulsa un valor para editarlo. Activa los pasos del 1 al 8 en los ritmos.|上下拖动旋钮或点击数值进行编辑。在节奏模块中切换第 1 至 8 步。|ノブを上下にドラッグするか、値を押して編集します。リズムは 1～8 の各ステップを切り替えます。|노브를 위아래로 끌거나 값을 눌러 수정하세요. 리듬은 1~8단계를 켜고 끌 수 있습니다.|Ziehe Regler vertikal oder klicke zum Bearbeiten auf einen Wert. Schalte bei Rhythmen die Schritte 1–8 ein oder aus.
h3|Trascina un cavo o tocca due prese. Tocca il cavo o l’innesto per aprire il dialogo. Puoi scollegare i pezzi o, se compatibili, passare da cavo a innesto e viceversa.|Drag a cable or tap two ports. Tap a cable or joint to open its dialog. Disconnect the parts or switch between cable and dock when compatible.|Faites glisser un câble ou touchez deux prises. Touchez le câble ou le raccord pour ouvrir ses options. Vous pouvez débrancher les pièces ou, si elles sont compatibles, passer du câble au raccord et inversement.|Arrastra un cable o toca dos tomas. Toca el cable o el acople para abrir sus opciones. Puedes desconectar las piezas o, si son compatibles, cambiar entre cable y acople.|拖动线缆或依次点按两个端口。点按线缆或接头打开对话框，可断开连接，也可在兼容时切换线缆和对接。|ケーブルをドラッグするか、端子を順にタップします。ケーブルや接合部をタップするとダイアログが開き、切断や対応する接続方法の切り替えができます。|케이블을 끌거나 단자 두 개를 누르세요. 케이블이나 연결부를 눌러 대화 상자를 열고 연결을 끊거나 호환되는 경우 연결 방식을 전환하세요.|Ziehe ein Kabel oder tippe zwei Buchsen an. Tippe auf das Kabel oder die Kupplung, um den Dialog zu öffnen. Dort kannst du die Verbindung trennen oder bei passenden Teilen zwischen Kabel und Kupplung wechseln.
h4|Sposta i moduli dal titolo. Il menu con i tre punti gestisce porte e cavi e permette di cambiare il numero di ingressi del mixer.|Drag a title to move a module. Use the three-dot menu to manage ports, cables and mixer input count.|Déplacez un module par son titre. Le menu à trois points gère les ports, les câbles et le nombre d’entrées du mixeur.|Mueve módulos desde su título. El menú de tres puntos permite gestionar puertos, cables y número de entradas del mezclador.|拖动标题可移动模块。使用三点菜单管理端口、线缆和混音器输入数。|タイトルをドラッグして移動します。三点メニューで端子、ケーブル、ミキサーの入力数を管理します。|제목을 끌어 모듈을 이동하세요. 점 세 개 메뉴에서 포트, 케이블, 믹서 입력 수를 관리합니다.|Verschiebe Module am Titel. Das Dreipunktmenü verwaltet Anschlüsse, Kabel und die Anzahl der Mischpulteingänge.
h5|Il saldo è virtuale. Banco e acquisti restano nel browser. Riporre un modulo rimuove i cavi e conserva le impostazioni.|The balance is virtual. Your studio and purchases stay in this browser. Storing removes cables but keeps settings.|Le solde est virtuel. Atelier et achats restent dans ce navigateur. Ranger un module retire les câbles et conserve les réglages.|El saldo es virtual. El estudio y las compras se guardan en este navegador. Al guardar un módulo se quitan los cables y se conservan los ajustes.|余额为虚拟货币。工作台和购买记录保存在本浏览器。收起模块会移除线缆并保留设置。|残高は仮想通貨です。スタジオと購入履歴はこのブラウザに保存されます。収納するとケーブルは外れ、設定は残ります。|잔액은 가상 화폐입니다. 작업대와 구매 내역은 이 브라우저에 저장됩니다. 보관 시 케이블은 분리되고 설정은 유지됩니다.|Das Guthaben ist virtuell. Studio und Käufe bleiben in diesem Browser. Beim Einlagern werden Kabel entfernt und Einstellungen behalten.
`);

dictionary(`
desc_peak|Esalta o attenua una zona dello spettro.|Boost or cut a frequency range.|Renforcez ou atténuez une bande de fréquences.|Realza o atenúa una banda de frecuencias.|提升或衰减选定频段。|指定の帯域を強調または減衰。|특정 대역을 강조하거나 줄입니다.|Hebt einen Frequenzbereich an oder senkt ihn ab.
desc_loweq|Regola il peso delle frequenze basse.|Adjust the low end of the sound.|Réglez la présence des graves.|Ajusta el peso de los graves.|调节低频的厚度。|低域の厚みを調整。|저음의 무게감을 조절합니다.|Regelt die Stärke der Bässe.
desc_higheq|Schiarisci o ammorbidisci le frequenze alte.|Brighten or soften the high end.|Éclaircissez ou adoucissez les aigus.|Da brillo o suaviza los agudos.|增强或柔化高频。|高域の明るさを調整。|고음을 밝게 하거나 부드럽게 합니다.|Betont oder mildert die Höhen.
desc_echo|Sei ripetizioni sempre più deboli.|Six progressively quieter repeats.|Six répétitions de plus en plus douces.|Seis repeticiones cada vez más suaves.|六次逐渐减弱的回声。|6 回の反復で次第に減衰。|여섯 번 반복하며 점점 작아집니다.|Sechs zunehmend leisere Wiederholungen.
desc_slap|Aggiungi una singola copia ritardata.|Add a single delayed copy.|Ajoutez une copie retardée du signal.|Añade una copia retardada de la señal.|加入一次延迟的信号。|遅れた音を一度だけ追加。|지연된 소리를 한 번 더합니다.|Fügt eine verzögerte Kopie hinzu.
desc_verb|Simula le riflessioni di uno spazio stereo.|Simulate reflections in a stereo space.|Simule les réflexions d’un espace stéréo.|Simula las reflexiones de un espacio estéreo.|模拟立体空间中的声波反射。|ステレオ空間の反響を再現。|스테레오 공간의 잔향을 재현합니다.|Simuliert die Reflexionen eines Stereoraums.
desc_chorus|Sovrapponi una seconda voce con lievi oscillazioni.|Layer a gently shifting second voice.|Ajoutez une seconde voix légèrement modulée.|Superpone una segunda voz ligeramente modulada.|叠加轻微起伏的第二声部。|わずかに揺れる音を重ねます。|살짝 흔들리는 소리를 겹칩니다.|Mischt eine leicht schwebende zweite Stimme bei.
desc_flanger|Un ritardo brevissimo crea un timbro metallico.|Very short delays create a metallic sweep.|Un très court retard crée un balayage métallique.|Un retardo muy breve crea un barrido metálico.|极短延迟产生金属扫频声。|短い遅延で金属的なうねりを作ります。|짧은 지연으로 금속성 울림을 만듭니다.|Kurze Verzögerungen erzeugen einen metallischen Klang.
desc_phaser|Quattro stadi di fase per un suono in movimento.|Four shifting phase stages add motion.|Quatre étages de phase animent le timbre.|Cuatro etapas de fase dan movimiento al sonido.|四级移相让声音流动起来。|4 段の位相変化で動きを追加。|네 단계로 위상을 바꿔 움직임을 줍니다.|Vier Phasenstufen bringen Bewegung in den Klang.
desc_tremolo|Fai pulsare il volume a ritmo regolare.|Pulse the volume at a steady rate.|Faites pulser le volume à intervalles réguliers.|Haz que el volumen pulse a ritmo constante.|让音量有规律地起伏。|音量を周期的に変化させます。|음량을 규칙적으로 변화시킵니다.|Lässt die Lautstärke gleichmäßig pulsieren.
desc_vibrato|Fai oscillare l’altezza del suono.|Make the pitch gently fluctuate.|Faites osciller la hauteur du son.|Haz oscilar la altura del sonido.|让音高周期性波动。|音程を周期的に揺らします。|음높이를 주기적으로 흔듭니다.|Lässt die Tonhöhe schwanken.
desc_autopan|Sposta il suono tra sinistra e destra.|Sweep the sound from left to right.|Déplacez le son de gauche à droite.|Mueve el sonido entre izquierda y derecha.|让声音在左右声道间移动。|音を左右に移動させます。|소리를 좌우로 이동시킵니다.|Bewegt den Klang zwischen links und rechts.
desc_ring|Moltiplica il segnale per una sinusoide.|Multiply the signal by a sine wave.|Multiplie le signal par une sinusoïde.|Multiplica la señal por una onda sinusoidal.|将信号与正弦波相乘。|信号に正弦波を掛け合わせます。|신호에 사인파를 곱합니다.|Multipliziert das Signal mit einer Sinuswelle.
desc_saturate|Arrotonda i picchi e aggiungi armoniche.|Round off peaks and add harmonics.|Arrondissez les crêtes et ajoutez des harmoniques.|Suaviza los picos y añade armónicos.|柔化峰值并增加谐波。|ピークを丸めて倍音を追加。|피크를 부드럽게 하고 배음을 더합니다.|Rundet Spitzen ab und fügt Obertöne hinzu.
desc_fuzz|Taglia i picchi per una distorsione ruvida.|Clip peaks for a gritty distortion.|Écrêtez le signal pour une distorsion rugueuse.|Recorta los picos para una distorsión áspera.|削去峰值，产生粗粝失真。|ピークを切り取り荒い歪みを作ります。|피크를 잘라 거친 왜곡을 만듭니다.|Kappt Spitzen für eine raue Verzerrung.
desc_crush|Riduci la risoluzione da 12 a 2 bit.|Reduce resolution from 12 to 2 bits.|Réduisez la résolution de 12 à 2 bits.|Reduce la resolución de 12 a 2 bits.|将分辨率从 12 位降至 2 位。|12～2 ビットで解像度を調整。|해상도를 12비트에서 2비트까지 줄입니다.|Reduziert die Auflösung von 12 auf 2 Bit.
desc_compress|Riduci le differenze di volume.|Reduce differences in loudness.|Réduisez les écarts de volume.|Reduce las diferencias de volumen.|缩小音量差异。|音量の差を抑えます。|음량 차이를 줄입니다.|Verringert Lautstärkeunterschiede.
desc_limit|Contieni i picchi oltre la soglia.|Tame peaks above a threshold.|Atténuez les crêtes au-dessus du seuil.|Controla los picos que superan el umbral.|抑制超过阈值的峰值。|しきい値を超えたピークを抑えます。|임계값을 넘는 피크를 억제합니다.|Dämpft Spitzen oberhalb der Schwelle.
desc_gain|Regola il segnale tra −24 e +24 dB.|Adjust the signal from −24 to +24 dB.|Réglez le signal de −24 à +24 dB.|Ajusta la señal entre −24 y +24 dB.|在 −24 至 +24 dB 间调节信号。|−24～+24 dB でゲインを調整。|−24~+24 dB 범위에서 조절합니다.|Regelt das Signal von −24 bis +24 dB.
desc_stereo|Posiziona il suono nel campo stereo.|Place the sound in the stereo field.|Placez le son dans le champ stéréo.|Sitúa el sonido en el campo estéreo.|设置声音在立体声场中的位置。|ステレオ空間の位置を調整。|스테레오 공간에 소리를 배치합니다.|Platziert den Klang im Stereofeld.
desc_invert|Inverti il segno del segnale.|Reverse the signal’s polarity.|Inversez la polarité du signal.|Invierte la polaridad de la señal.|反转信号极性。|信号の極性を反転。|신호의 극성을 반전합니다.|Kehrt die Polarität des Signals um.
`);
dictionary(`
rename|Rinomina|Rename|Renommer|Renombrar|重命名|名前を変更|이름 변경|Umbenennen
nameHint|Lascia vuoto per usare il nome predefinito.|Leave blank to use the default name.|Laissez vide pour rétablir le nom par défaut.|Deja el campo vacío para usar el nombre original.|留空以恢复默认名称。|空欄で既定の名前に戻します。|비워 두면 기본 이름으로 돌아갑니다.|Leer lassen, um den Standardnamen zu verwenden.
`);
dictionary(`
mute|Mute|Mute|Muet|Silenciar|静音|ミュート|음소거|Stummschalten
noteShift|Note Shifter|Note Shifter|Transposeur|Transpositor|音符移调器|ノートシフター|노트 시프터|Notentransposer
shiftOct|Ottave|Octaves|Octaves|Octavas|八度|オクターブ|옥타브|Oktaven
shiftSemi|Semitoni|Semitones|Demi-tons|Semitonos|半音|半音|반음|Halbtöne
shiftFine|Detune|Detune|Désaccord|Afinación|微调|微調整|미세 조정|Feinstimmung
desc_noteShift|Traspone le nuove note. Quelle già in corso mantengono l’altezza.|Transposes new notes. Held notes keep their pitch.|Transpose les nouvelles notes sans changer les notes tenues.|Transporta las notas nuevas sin cambiar las sostenidas.|仅移调新音符，保持已按下的音高。|新しい音だけを移調します。|새 음만 조옮김합니다.|Transponiert neue Noten. Gehaltene Töne bleiben unverändert.
modeActive|Attivo|Active|Actif|Activo|启用|有効|활성|Aktiv
modeMuted|Muto|Muted|Muet|Silenciado|静音|ミュート|음소거|Stumm
bypass|Bypass|Bypass|Contournement|Bypass|旁通|バイパス|바이패스|Bypass
`);
dictionary(`
rack|Gruppo|Group|Groupe|Grupo|组合|グループ|그룹|Gruppe
select|Selezione multipla|Multi-select|Sélection multiple|Selección múltiple|多选|複数選択|다중 선택|Mehrfachauswahl
selectHint|Tocca i titoli o traccia un riquadro.|Tap titles or draw a box.|Touchez les titres ou tracez un cadre.|Toca los títulos o dibuja un recuadro.|点击标题或框选。|タイトルを選ぶか範囲を囲みます。|제목을 누르거나 영역을 그리세요.|Titel antippen oder Rahmen ziehen.
needChain|Seleziona una catena con un unico modulo finale.|Select a chain with one final module.|Sélectionnez une chaîne avec un seul module final.|Selecciona una cadena con un único módulo final.|请选择只有一个末端模块的信号链。|終端が 1 つのチェーンを選んでください。|마지막 모듈이 하나인 체인을 선택하세요.|Wähle eine Kette mit nur einem Endmodul.
midCable|I cavi esterni devono entrare nel primo modulo o uscire dall’ultimo.|External cables must enter the first module or leave the last.|Les câbles externes doivent entrer au début ou sortir à la fin de la chaîne.|Los cables externos deben entrar al principio o salir al final.|外部线缆必须从首个模块输入或从末端输出。|外部ケーブルは先頭の入力と末尾の出力のみ接続できます。|외부 케이블은 첫 입력과 마지막 출력에만 연결할 수 있습니다.|Externe Kabel dürfen nur am Anfang hinein- oder am Ende hinausführen.
selected|@0 selezionati|@0 selected|@0 sélectionnés|@0 seleccionados|已选择 @0 项|@0 個を選択中|@0개 선택|@0 ausgewählt
fold|Raggruppa|Group|Regrouper|Agrupar|组合|グループ化|그룹화|Gruppieren
enter|Entra|Open|Ouvrir|Abrir|进入|開く|열기|Öffnen
unfold|Scomponi|Ungroup|Dissocier|Desagrupar|取消组合|グループ解除|그룹 해제|Auflösen
back|Indietro|Back|Retour|Volver|返回|戻る|뒤로|Zurück
h6|Usa il puntatore in basso o Maiusc + clic sui titoli. Trascina un titolo selezionato per spostare tutti i moduli. Raggruppa una catena ed entra per modificarla.|Use the pointer tool or Shift-click titles. Drag any selected title to move them together. Group a chain and open it to edit its controls.|Utilisez le pointeur ou Maj + clic sur les titres. Déplacez la sélection par un titre. Regroupez une chaîne et ouvrez-la pour la régler.|Usa el puntero o Mayús + clic en los títulos. Arrastra un título para mover la selección. Agrupa la cadena y ábrela para editarla.|用指针工具或按住 Shift 点击标题多选。拖动标题可一起移动。组合后可进入调整参数。|ポインターまたは Shift クリックでタイトルを選び、まとめて移動します。グループを開くと調整できます。|포인터나 Shift 클릭으로 제목을 선택하고 함께 이동하세요. 그룹을 열어 값을 조절할 수 있습니다.|Mit dem Zeiger oder Umschaltklick Titel auswählen und gemeinsam verschieben. Gruppen zum Bearbeiten öffnen.
`);
dictionary(`
dock|Vista laterale|Side panel|Panneau latéral|Panel lateral|侧边栏|サイドバー|사이드바|Seitenleiste
expand|Vista completa|Full view|Pleine page|Vista completa|全屏视图|全画面表示|전체 보기|Vollansicht
dragHere|Trascina sul banco|Drag to studio|Glisser sur l’atelier|Arrastrar al estudio|拖到工作台|スタジオへドラッグ|작업대로 끌기|Ins Studio ziehen
dragBuy|Trascina sul banco per acquistare e posizionare.|Drag onto the studio to buy and place.|Glissez dans l’atelier pour acheter et placer.|Arrastra al estudio para comprar y colocar.|拖到工作台即可购买并放置。|スタジオにドラッグして購入・配置。|작업대로 끌어 구매하고 배치하세요.|Zum Kaufen und Platzieren ins Studio ziehen.
dragPlace|Trascina sul banco per posizionare. Rivendita al 50%.|Drag to place. Resell for 50%.|Glissez pour placer. Revente à 50 %.|Arrastra para colocar. Reventa al 50 %.|拖动放置，按半价出售。|ドラッグで配置。半額で売却できます。|끌어서 배치하고 50%에 되파세요.|Zum Platzieren ziehen. Verkauf zum halben Preis.
h7|Trascina uno strumento sul banco dai sei puntini. Dallo shop paghi al rilascio, dall’armadio lo sposti gratuitamente.|Drag the six dots to place a module. Shop drops charge the price. Cabinet moves are free.|Glissez les six points pour placer un module. L’achat se fait au dépôt. Déplacer depuis l’armoire est gratuit.|Arrastra los seis puntos. Se cobra al soltar desde la tienda. Mover desde el armario es gratis.|拖动六个点来放置模块。从商店拖放会扣款，从乐器柜移出免费。|6 つの点をドラッグして配置します。ショップからの配置は有料、楽器棚からは無料です。|여섯 점을 끌어 배치하세요. 상점에서 놓으면 결제되고 보관함에서는 무료입니다.|Ziehe an den sechs Punkten. Beim Ablegen aus dem Shop wird der Preis abgezogen, aus dem Schrank ist es kostenlos.
`);
dictionary(`
sessions|Le mie sessioni|My sessions|Mes sessions|Mis sesiones|我的会话|マイセッション|내 세션|Meine Sessions
newSession|Nuova sessione|New session|Nouvelle session|Nueva sesión|新建会话|新規セッション|새 세션|Neue Session
untitled|Senza titolo|Untitled|Sans titre|Sin título|未命名|無題|제목 없음|Unbenannt
sessionName|Nome della sessione|Session name|Nom de la session|Nombre de sesión|会话名称|セッション名|세션 이름|Name der Session
copyName|Copia|Copy|Copie|Copia|副本|コピー|사본|Kopie
duplicate|Duplica|Duplicate|Dupliquer|Duplicar|创建副本|複製|복제|Duplizieren
removeSession|Elimina|Delete|Supprimer|Eliminar|删除|削除|삭제|Löschen
confirmRemove|Vuoi eliminare la sessione “@0” con tutti i suoi strumenti e collegamenti?|Delete “@0” and all its modules and connections?|Supprimer « @0 » avec tous ses modules et câbles ?|¿Eliminar «@0» con sus módulos y conexiones?|删除“@0”及其所有模块和连接？|「@0」とすべてのモジュール、接続を削除しますか？|‘@0’ 세션과 모든 모듈 및 연결을 삭제할까요?|„@0“ mit allen Modulen und Verbindungen löschen?
guest|Non salvato|Unsaved|Non enregistré|Sin guardar|未保存|未保存|저장 안 됨|Ungespeichert
guestTip|Come ospite riparti da zero a ogni visita. Accedi prima di iniziare per salvare le sessioni. Il banco di prova non verrà trasferito.|Guests start fresh on every visit. Sign in before you start to save sessions. Your guest work won’t carry over.|En mode invité, vous repartez de zéro à chaque visite. Connectez-vous avant de commencer pour enregistrer vos sessions. Le travail en mode invité ne sera pas transféré.|Como invitado empiezas de cero en cada visita. Inicia sesión antes de empezar para guardar tus sesiones. El trabajo como invitado no se transferirá.|访客每次访问都会从头开始。请先登录再创作，以便保存会话。访客模式下的作品不会转入账户。|ゲストは毎回初期状態から始まります。セッションを保存するには作業前にログインしてください。ゲストの作業内容は引き継がれません。|게스트는 방문할 때마다 처음부터 시작합니다. 세션을 저장하려면 작업 전에 로그인하세요. 게스트 작업은 계정으로 이전되지 않습니다.|Als Gast beginnst du bei jedem Besuch von vorn. Melde dich vor dem Start an, um Sessions zu speichern. Deine Arbeit als Gast wird nicht übernommen.
pending|Sincronizzazione in attesa|Sync pending|Synchronisation en attente|Sincronización pendiente|等待同步|同期待ち|동기화 대기 중|Synchronisierung ausstehend
saving|Sincronizzazione…|Syncing…|Synchronisation…|Sincronizando…|正在同步…|同期中…|동기화 중…|Synchronisierung …
synced|Salvato nel cloud|Saved to cloud|Enregistré dans le cloud|Guardado en la nube|已保存到云端|クラウドに保存済み|클라우드에 저장됨|In der Cloud gespeichert
offlinePending|Cloud non raggiungibile. Riproverò automaticamente.|Cloud unavailable. Will retry automatically.|Cloud indisponible. Nouvel essai automatique.|Nube no disponible. Se reintentará automáticamente.|云端不可用，将自动重试。|クラウドに接続できません。自動的に再試行します。|클라우드에 연결할 수 없어 자동으로 다시 시도합니다.|Cloud nicht erreichbar. Automatischer Neuversuch folgt.
syncNow|Sincronizza|Sync now|Synchroniser|Sincronizar|同步|同期|동기화|Synchronisieren
reloadCloud|Versione cloud in attesa. Ferma l’audio e sincronizza.|Cloud update pending. Stop audio and sync.|Mise à jour en attente. Coupez le son puis synchronisez.|Actualización pendiente. Detén el audio y sincroniza.|有待处理的云端更新。停止音频并同步。|クラウド更新待ち。音声を止めて同期してください。|클라우드 업데이트 대기 중입니다. 소리를 끄고 동기화하세요.|Cloud-Update ausstehend. Ton stoppen und synchronisieren.
conflict|La sessione è cambiata altrove. Ho conservato entrambe le versioni.|Edited elsewhere. Both versions have been kept.|Modification sur un autre appareil. Les deux versions sont conservées.|Se editó en otro dispositivo. Se conservaron ambas versiones.|其他设备有更改，已保留两个版本。|別の端末で変更されたため、両方を保持しました。|다른 기기에서 변경되어 두 버전을 모두 보관했습니다.|Anderswo geändert. Beide Versionen wurden behalten.
staleDelete|Sessione già eliminata o modificata su un altro dispositivo.|Already deleted or changed elsewhere.|Session déjà supprimée ou modifiée ailleurs.|Sesión eliminada o modificada en otro dispositivo.|会话已在别处删除或修改。|別の端末で削除または変更済みです。|다른 기기에서 삭제 또는 변경되었습니다.|Bereits anderswo gelöscht oder geändert.
badSave|Impossibile leggere una delle sessioni.|A session could not be opened.|Impossible de lire une session.|No se pudo abrir una sesión.|无法读取会话。|セッションを開けません。|세션을 열 수 없습니다.|Eine Session konnte nicht geöffnet werden.
myAccount|Account|Account|Compte|Cuenta|账户|アカウント|계정|Konto
signIn|Accedi|Sign in|Connexion|Acceder|登录|ログイン|로그인|Anmelden
signUp|Registrati|Sign up|Créer un compte|Crear cuenta|注册|新規登録|회원가입|Registrieren
signOut|Esci|Sign out|Déconnexion|Cerrar sesión|退出登录|ログアウト|로그아웃|Abmelden
withProvider|Accedi con @0|Sign in with @0|Continuer avec @0|Acceder con @0|使用 @0 登录|@0 でログイン|@0 계정으로 로그인|Mit @0 anmelden
emailField|Email|Email|E-mail|Correo electrónico|电子邮箱|メールアドレス|이메일|E-Mail
passwordField|Password|Password|Mot de passe|Contraseña|密码|パスワード|비밀번호|Passwort
recoverPw|Password dimenticata?|Forgot password?|Mot de passe oublié ?|¿Olvidaste la contraseña?|忘记密码？|パスワードを忘れた場合|비밀번호 찾기|Passwort vergessen?
newPw|Nuova password|New password|Nouveau mot de passe|Nueva contraseña|新密码|新しいパスワード|새 비밀번호|Neues Passwort
sendEmail|Invia link|Send link|Envoyer le lien|Enviar enlace|发送链接|リンクを送信|링크 보내기|Link senden
updatedPw|Password aggiornata.|Password updated.|Mot de passe modifié.|Contraseña actualizada.|密码已更新。|パスワードを変更しました。|비밀번호를 변경했습니다.|Passwort geändert.
notConnected|Accesso non disponibile. Puoi suonare come ospite, ma le modifiche andranno perse quando esci o ricarichi la pagina.|Sign-in is unavailable. Play as a guest. Changes are lost when you leave or reload.|Connexion indisponible. Vous pouvez jouer en mode invité. Vos modifications seront perdues en quittant ou en actualisant la page.|No se puede iniciar sesión. Puedes tocar como invitado. Los cambios se perderán al salir o recargar la página.|暂时无法登录。你可以作为访客演奏，离开或刷新页面后更改将丢失。|ログインできません。ゲストとして演奏できます。ページを離れるか再読み込みすると変更は失われます。|로그인할 수 없습니다. 게스트로 연주할 수 있으며 페이지를 떠나거나 새로고침하면 변경 사항이 사라집니다.|Anmeldung nicht verfügbar. Du kannst als Gast spielen. Beim Verlassen oder Neuladen der Seite gehen Änderungen verloren.
mailRestricted|In questa fase di prova possiamo inviare email solo agli indirizzi autorizzati. Puoi continuare come ospite.|During testing, we can only email approved addresses. You can continue as a guest.|Pendant les tests, seuls les destinataires autorisés peuvent recevoir des e-mails. Vous pouvez continuer en mode invité.|Durante las pruebas solo podemos enviar correos a direcciones autorizadas. Puedes continuar como invitado.|测试期间只能向获准的邮箱发送邮件。你可以继续以访客身份使用。|テスト中は承認済みのアドレスにのみメールを送信できます。ゲストとして続行できます。|테스트 중에는 승인된 주소로만 이메일을 보낼 수 있습니다. 게스트로 계속 이용할 수 있습니다.|Während der Testphase können wir nur an freigegebene Adressen E-Mails senden. Du kannst als Gast fortfahren.
authError|Accesso non riuscito. Controlla i dati e riprova.|Sign-in failed. Check your details and retry.|Connexion impossible. Vérifiez vos données et réessayez.|No se pudo acceder. Comprueba los datos e inténtalo de nuevo.|登录失败，请检查信息后重试。|ログインできません。入力内容を確認してください。|로그인 실패. 입력 정보를 확인하세요.|Anmeldung fehlgeschlagen. Prüfe deine Angaben.
strongPw|Usa almeno 8 caratteri e una password robusta.|Use a strong password of at least 8 characters.|Choisissez au moins 8 caractères et un mot de passe fort.|Usa una contraseña segura de 8 caracteres o más.|请使用至少 8 位的强密码。|8 文字以上の強いパスワードを使用してください。|8자 이상의 강력한 비밀번호를 사용하세요.|Verwende ein sicheres Passwort mit mindestens 8 Zeichen.
verifyMail|Controlla la posta e apri il link nello stesso browser.|Check your email and open the link in this browser.|Ouvrez le lien reçu par e-mail dans ce navigateur.|Abre el enlace del correo en este navegador.|请在此浏览器中打开邮件中的链接。|メールのリンクを同じブラウザで開いてください。|이 브라우저에서 이메일 링크를 열어 주세요.|Öffne den Link aus der E-Mail im selben Browser.
tooMany|Troppi tentativi. Riprova più tardi.|Too many attempts. Try later.|Trop de tentatives. Réessayez plus tard.|Demasiados intentos. Prueba más tarde.|尝试次数过多，请稍后重试。|しばらくしてからお試しください。|잠시 후 다시 시도하세요.|Zu viele Versuche. Bitte später erneut versuchen.
waiting|Attendi…|Please wait…|Patientez…|Espera…|请稍候…|お待ちください…|잠시만 기다려 주세요…|Bitte warten …
logoutPending|Modifiche ancora locali. Uscire comunque e sincronizzarle al prossimo accesso su questo dispositivo?|Changes are still local. Sign out and sync next time you sign in on this device?|Modifications locales en attente. Se déconnecter et synchroniser à la prochaine connexion sur cet appareil ?|Hay cambios locales pendientes. ¿Salir y sincronizar al volver a acceder en este dispositivo?|更改仍在本地。退出并在下次从此设备登录时同步吗？|未同期の変更があります。ログアウトして、この端末で次回ログイン時に同期しますか？|변경 사항이 로컬에 있습니다. 로그아웃하고 이 기기에서 다음 로그인 시 동기화할까요?|Lokale Änderungen ausstehend. Abmelden und beim nächsten Anmelden auf diesem Gerät synchronisieren?
`);

dictionary(`
createRack|Crea strumento|Create instrument|Créer un instrument|Crear instrumento|创建乐器|楽器を作成|악기 만들기|Instrument erstellen
rackName|Nome dello strumento|Instrument name|Nom de l’instrument|Nombre del instrumento|乐器名称|楽器名|악기 이름|Instrumentenname
panelControls|Parametri esposti|Exposed controls|Paramètres visibles|Parámetros visibles|面板参数|表示するパラメーター|표시할 매개변수|Sichtbare Parameter
sequence|Sequenza|Sequence|Séquence|Secuencia|序列|シーケンス|시퀀스|Sequenz
`);

dictionary(`
inUse|In uso|In use|Utilisé|En uso|使用中|使用中|사용 중|In Verwendung
editPanel|Modifica pannello|Edit panel|Modifier le panneau|Editar panel|编辑面板|パネルを編集|패널 편집|Panel bearbeiten
panelOrder|Nomi e ordine|Names & order|Noms et ordre|Nombres y orden|名称与顺序|名前と順序|이름 및 순서|Namen und Reihenfolge
moveUp|Sposta su|Move up|Monter|Subir|上移|上へ|위로|Nach oben
moveDown|Sposta giù|Move down|Descendre|Bajar|下移|下へ|아래로|Nach unten
`);

dictionary(`
rewind|Torna all’inizio|Rewind|Revenir au début|Volver al inicio|回到开头|先頭に戻る|처음으로|Zum Anfang
halt|Ferma|Stop|Arrêter|Detener|停止|停止|정지|Stopp
runClock|Riproduci|Play|Lire|Reproducir|播放|再生|재생|Abspielen
pauseClock|Pausa|Pause|Pause|Pausa|暂停|一時停止|일시 정지|Pause
notes|Note|Notes|Notes|Notas|音符|ノート|음표|Noten
phrases|Sequenze|Sequences|Séquences|Secuencias|序列|シーケンス|시퀀스|Sequenzen
trigger|Impulso|Trigger|Impulsion|Pulso|触发|トリガー|트리거|Trigger
wrongSignal|Queste porte usano segnali diversi.|These ports use different signals.|Signaux incompatibles.|Señales incompatibles.|信号不兼容。|信号が異なります。|신호가 다릅니다.|Signale nicht kompatibel.
occupied|Ingresso occupato. Scollega prima il cavo.|Input in use. Disconnect the cable first.|Débranchez d’abord le câble.|Desconecta primero el cable.|请先断开连线。|先にケーブルを外してください。|먼저 케이블을 분리하세요.|Zuerst Kabel abziehen.
`);

dictionary(`
seq|Sequencer|Sequencer|Séquenceur|Secuenciador|音序器|シーケンサー|시퀀서|Sequenzer
desc_seq|Crea loop di note. Collega l’uscita quadrata a un oscillatore.|Write loops and connect the square output to an oscillator.|Reliez la sortie carrée à un oscillateur.|Conecta la salida cuadrada a un oscilador.|将方形输出接到振荡器。|四角い出力をオシレーターに接続。|사각 출력을 오실레이터에 연결하세요.|Eckigen Ausgang mit Oszillator verbinden.
loopSetup|Modifica loop|Edit loop|Modifier la boucle|Editar bucle|编辑循环|ループを編集|루프 편집|Loop bearbeiten
addLoop|Aggiungi loop|Add loop|Ajouter une boucle|Añadir bucle|添加循环|ループを追加|루프 추가|Loop hinzufügen
chain|Riproduci tutti i loop in ordine|Play all loops in order|Enchaîner toutes les boucles|Reproducir todos en orden|按顺序播放所有循环|全ループを順番に再生|모든 루프 순서대로 재생|Alle Loops nacheinander
undo|Annulla o ripristina modifica|Undo or redo|Annuler ou rétablir|Deshacer o rehacer|撤销或重做|元に戻す・やり直す|실행 취소 또는 다시 실행|Rückgängig oder wiederholen
steps|Passi|Steps|Pas|Pasos|步数|ステップ数|스텝|Schritte
speed|Valore del passo|Step length|Valeur du pas|Duración del paso|步长|ステップ長|스텝 길이|Schrittlänge
duration|Durata in passi|Duration in steps|Durée en pas|Duración en pasos|持续步数|長さ（ステップ）|길이(스텝)|Dauer in Schritten
velocity|Intensità|Velocity|Vélocité|Intensidad|力度|ベロシティ|세기|Anschlagstärke
rest|Pausa|Rest|Silence|Silencio|休止|休符|쉼표|Pause
lockNote|Blocca nella generazione|Keep when generating|Conserver à la génération|Fijar al generar|生成时锁定|生成時に固定|생성 시 고정|Bei Erzeugung sperren
saveClip|Salva sequenza|Save sequence|Enregistrer la séquence|Guardar secuencia|保存序列|シーケンスを保存|시퀀스 저장|Sequenz speichern
savedClip|“@0” salvata in Sequenze|“@0” saved in Sequences|« @0 » enregistrée|«@0» guardada|已保存“@0”|「@0」を保存しました|‘@0’ 저장됨|„@0“ gespeichert
limitLoops|Massimo 16 loop per strumento.|Up to 16 loops per instrument.|16 boucles maximum.|Máximo 16 bucles.|最多16个循环。|最大16ループ。|최대 16개 루프.|Maximal 16 Loops.
importFile|Importa JSON|Import JSON|Importer JSON|Importar JSON|导入 JSON|JSON を読み込む|JSON 가져오기|JSON importieren
exportProject|Esporta sessione corrente|Export current session|Exporter la session active|Exportar sesión actual|导出当前会话|現在のセッションを書き出す|현재 세션 내보내기|Aktuelle Sitzung exportieren
exportLoop|Esporta loop · PM|Export loop · PM|Exporter la boucle · PM|Exportar bucle · PM|导出循环 · PM|ループを書き出す · PM|루프 내보내기 · PM|Loop exportieren · PM
importCopy|Importa una copia|Import a copy|Importer une copie|Importar una copia|导入副本|コピーを読み込む|사본 가져오기|Kopie importieren
badFile|File incompatibile. Scegli una sessione Studio o una sola sequenza del tipo corretto.|Unsupported file. Choose a Studio session or a matching single sequence.|Fichier incompatible. Choisissez une session ou une séquence du bon type.|Archivo incompatible. Selecciona una sesión o una secuencia válida.|请选择会话或匹配的单个序列。|セッションまたは対応する単一シーケンスを選択してください。|세션 또는 호환되는 단일 시퀀스를 선택하세요.|Sitzung oder einzelne passende Sequenz wählen.
clipPrice|Aggiungi @0 al banco per @1?|Add @0 to the desk for @1?|Ajouter @0 pour @1 ?|¿Añadir @0 por @1?|花 @1 添加 @0？|@1で@0を追加しますか？|@1에 @0 추가?|@0 für @1 hinzufügen?
clipHint|Scegli una sequenza per aggiungerla come nuovo loop.|Select a sequence to add it as a new loop.|Choisissez une séquence à ajouter en boucle.|Añade una secuencia como nuevo bucle.|选择序列以添加新循环。|シーケンスを新しいループに追加します。|시퀀스를 새 루프로 추가하세요.|Sequenz als neuen Loop hinzufügen.
clipTip|Apri una copia su un nuovo strumento o usa la cartella sul pannello di uno che hai già.|Open a copy on a new instrument or use the folder on one you own.|Ouvrez une copie sur un nouvel instrument ou via le dossier d’un instrument existant.|Abre una copia en un instrumento nuevo o desde la carpeta de uno existente.|在新乐器上打开副本，或使用现有乐器的文件夹。|新しい楽器または既存の楽器のフォルダからコピーを開きます。|새 악기나 기존 악기 폴더에서 사본을 여세요.|Kopie auf neuem Instrument oder über dessen Ordner öffnen.
removeClip|Elimina sequenza|Delete sequence|Supprimer la séquence|Eliminar secuencia|删除序列|シーケンスを削除|시퀀스 삭제|Sequenz löschen
`);

dictionary(`
generator|Generator|Generator|Générateur|Generador|生成器|ジェネレーター|생성기|Generator
desc_generator|Collega il rombo a un sequencer per generare note da una ricetta.|Connect the diamond to a sequencer to generate notes from a recipe.|Reliez le losange au séquenceur pour générer des notes.|Conecta el rombo a un secuenciador para generar notas.|将菱形端口连接至音序器来生成音符。|ひし形をシーケンサーに接続して音符を生成します。|마름모를 시퀀서에 연결하여 음표를 생성하세요.|Raute mit einem Sequenzer verbinden und Noten erzeugen.
recipe|Ricetta|Recipe|Recette|Receta|配方|レシピ|레시피|Rezept
generate|Genera|Generate|Générer|Generar|生成|生成|생성|Erzeugen
useRecipe|Usa ricetta della sequenza|Use sequence recipe|Recette de la séquence|Receta de la secuencia|使用序列配方|シーケンスのレシピを使う|시퀀스 레시피 사용|Sequenzrezept übernehmen
plugGen|Collega il rombo al sequencer.|Connect the diamond to a sequencer.|Reliez le losange au séquenceur.|Conecta el rombo al secuenciador.|请连接音序器。|シーケンサーに接続してください。|시퀀서에 연결하세요.|Mit Sequenzer verbinden.
rootKey|Tonalità|Key|Tonalité|Tonalidad|调性|キー|조성|Tonart
scaleName|Scala|Scale|Gamme|Escala|音阶|スケール|음계|Tonleiter
majorScale|Maggiore|Major|Majeure|Mayor|大调|メジャー|장조|Dur
minorScale|Minore|Minor|Mineure|Menor|小调|マイナー|단조|Moll
penta|Pentatonica maggiore|Major pentatonic|Pentatonique majeure|Pentatónica mayor|大调五声音阶|メジャーペンタ|장조 펜타토닉|Dur-Pentatonik
minorPenta|Pentatonica minore|Minor pentatonic|Pentatonique mineure|Pentatónica menor|小调五声音阶|マイナーペンタ|단조 펜타토닉|Moll-Pentatonik
blues|Blues|Blues|Blues|Blues|布鲁斯|ブルース|블루스|Blues
dorian|Dorica|Dorian|Dorienne|Dórica|多利亚|ドリアン|도리안|Dorisch
chromatic|Cromatica|Chromatic|Chromatique|Cromática|半音阶|半音階|반음계|Chromatisch
customScale|Personalizzata|Custom|Personnalisée|Personalizada|自定义|カスタム|사용자 설정|Eigene
lowest|Nota minima|Lowest note|Note la plus basse|Nota mínima|最低音|最低音|최저음|Tiefster Ton
highest|Nota massima|Highest note|Note la plus haute|Nota máxima|最高音|最高音|최고음|Höchster Ton
density|Densità|Density|Densité|Densidad|密度|密度|밀도|Dichte
densityPct|Densità %|Density %|Densité %|Densidad %|密度 %|密度 %|밀도 %|Dichte %
minVel|Intensità minima|Min velocity|Vélocité min.|Intensidad mínima|最小力度|最小ベロシティ|최소 세기|Min. Anschlag
maxVel|Intensità massima|Max velocity|Vélocité max.|Intensidad máxima|最大力度|最大ベロシティ|최대 세기|Max. Anschlag
variation|Variazione %|Variation %|Variation %|Variación %|变化 %|変化 %|변화 %|Variation %
autoLoop|Ogni giro|Each loop|À chaque tour|Cada vuelta|每次循环|毎ループ|루프마다|Jeder Loop
badRecipe|Verifica intervallo, scala e intensità. Serve almeno una nota valida.|Check range, scale and velocity. At least one note must be allowed.|Vérifiez la plage, la gamme et la vélocité.|Revisa rango, escala e intensidad.|请检查音域、音阶和力度。|音域、音階、強弱を確認してください。|음역, 음계, 세기를 확인하세요.|Tonumfang, Tonleiter und Anschlag prüfen.
`);

dictionary(`
drumMachine|Drum Machine|Drum Machine|Boîte à rythmes|Caja de ritmos|鼓机|ドラムマシン|드럼 머신|Drumcomputer
desc_drumMachine|Sequencer, kit e quattro inviluppi già montati sul banco.|Sequencer, kit and four envelopes assembled on the desk.|Séquenceur, kit et quatre enveloppes déjà assemblés.|Secuenciador, kit y cuatro envolventes ya montados.|预装音序器、鼓组和四个包络。|シーケンサー、キット、4つのエンベロープを接続済み。|시퀀서, 키트, 엔벌로프 4개가 연결된 세트입니다.|Sequencer, Kit und vier montierte Hüllkurven.
jointName|Innesto|Docked connection|Raccord|Acople|对接|接合部|장착 연결|Kupplung
asWire|Passa a cavo|Switch to cable|Passer au câble|Cambiar a cable|改用线缆|ケーブルに切り替え|케이블로 바꾸기|Zum Kabel wechseln
attachPart|Innesta|Dock|Emboîter|Acoplar|对接|装着|장착|Andocken
drums|Drum Sequencer|Drum Sequencer|Séquenceur rythmique|Secuenciador rítmico|鼓音序器|ドラムシーケンサー|드럼 시퀀서|Drum-Sequencer
desc_drums|Otto canali, colpi indipendenti e uscita KIT.|Eight channels, independent hits and KIT output.|Huit canaux, frappes indépendantes et sortie KIT.|Ocho canales, golpes independientes y salida KIT.|八通道、独立鼓点和 KIT 输出。|8チャンネル、個別の打音とKIT出力。|8개 채널, 독립 타격 및 KIT 출력.|Acht Kanäle, einzelne Schläge und KIT-Ausgang.
drumKit|Drum Kit|Drum Kit|Kit de batterie|Kit de batería|鼓组|ドラムキット|드럼 키트|Drumkit
desc_drumKit|Assegna un suono a ogni canale. Volume, pan e mute per voce.|Assign a sound per channel. Per-voice level, pan and mute.|Un son par canal. Volume, panoramique et sourdine par voix.|Un sonido por canal. Volumen, panorama y silencio por voz.|为各通道分配音色，单独调整音量、声像和静音。|各チャンネルの音を選択し、音色別に音量、パン、ミュートを設定。|채널마다 소리를 배정하고 음량, 팬, 음소거를 조절합니다.|Klang pro Kanal. Lautstärke, Panorama und Stummschaltung je Stimme.
envelope|Inviluppo|Envelope|Enveloppe|Envolvente|包络|エンベロープ|엔벌로프|Hüllkurve
desc_envelope|Da trigger a curva per filtri e livelli. Attacco 4 ms, durata 300 ms.|Trigger to filter or level envelope. 4 ms attack, 300 ms total.|Enveloppe pour filtre ou niveau. Attaque 4 ms, durée 300 ms.|Envolvente para filtro o nivel. Ataque de 4 ms, duración de 300 ms.|用于滤波器和电平。起音 4 毫秒，总时长 300 毫秒。|フィルターや音量の制御。アタック4ms、全長300ms。|필터와 레벨 제어용. 어택 4ms, 길이 300ms.|Für Filter und Pegel. 4 ms Anstieg, 300 ms Dauer.
kitBus|KIT · Tutti i canali|KIT · All channels|KIT · Tous les canaux|KIT · Todos los canales|KIT · 全部通道|KIT · 全チャンネル|KIT · 모든 채널|KIT · Alle Kanäle
followDrum|Segui la sequenza|Follow sequence|Suivre la séquence|Seguir la secuencia|跟随音序|シーケンスに従う|시퀀스 따르기|Sequenz folgen
iosProjection|Studio conserva tutti i colpi. Su iOS durata, intensità e probabilità possono cambiare.|Studio keeps every hit. On iOS, timing, velocity and probability may differ.|Studio garde chaque frappe. Sur iOS, durée, vélocité et probabilité peuvent changer.|Studio conserva cada golpe. En iOS pueden variar duración, intensidad y probabilidad.|Studio 保留所有鼓点。iOS 的时值、力度和概率可能不同。|Studio はすべての打音を保持します。iOS では長さ、強さ、確率が変わる場合があります。|Studio는 모든 타격을 보존합니다. iOS에서는 길이, 세기, 확률이 달라질 수 있습니다.|Studio erhält alle Schläge. Dauer, Stärke und Wahrscheinlichkeit können auf iOS abweichen.
oldMix|Compatibilità · Mix originale|Compatibility · Original mix|Compatibilité · Mixage initial|Compatibilidad · Mezcla original|兼容 · 原始混音|互換 · 元のミックス|호환성 · 원본 믹스|Kompatibilität · Originalmix
silentKit|Escludi il kit originale|Skip original kit|Exclure le kit initial|Excluir el kit original|排除原始鼓组|元のキットを除外|기존 키트 제외|Ursprüngliches Kit auslassen
kit|Preset|Presets|Préréglages|Patrones|预设|プリセット|프리셋|Presets
emptyKit|Vuoto|Empty|Vide|Vacío|空白|空|비어 있음|Leer
addRow|Aggiungi riga|Add row|Ajouter une ligne|Añadir fila|添加行|行を追加|행 추가|Zeile hinzufügen
removeRow|Rimuovi riga|Remove row|Supprimer la ligne|Eliminar fila|删除行|行を削除|행 삭제|Zeile entfernen
hit0|Silenzio|Silent|Silence|Silencio|静音|無音|무음|Stille
hitOn|Colpo|Hit|Frappe|Golpe|击打|ヒット|타격|Schlag
midiHint|Percussione MIDI|MIDI percussion|Percussion MIDI|Percusión MIDI|MIDI 打击乐|MIDI パーカッション|MIDI 타악기|MIDI-Percussion
lockHit|Proteggi passo|Lock step|Verrouiller le pas|Bloquear paso|锁定步进|ステップをロック|스텝 잠금|Schritt sperren
chance|Probabilità %|Probability %|Probabilité %|Probabilidad %|概率 %|確率 %|확률 %|Wahrscheinlichkeit %
soloRow|Solo|Solo|Solo|Solo|独奏|ソロ|솔로|Solo
voice|Suono|Sound|Son|Sonido|音色|音色|소리|Klang
detail|Dettagli colpo|Hit details|Détail du coup|Detalles del golpe|打击详情|打音の詳細|타격 상세|Schlagdetails
drumTip|Tocca un passo per attivarlo. Modifica intensità, probabilità e blocco nei dettagli.|Tap to toggle a step. Edit velocity, probability and lock in details.|Touchez un pas pour l’activer. Réglez vélocité, probabilité et verrouillage dans les détails.|Toca un paso para activarlo. Ajusta intensidad, probabilidad y bloqueo en detalles.|点按步进切换。在详情中设置力度、概率和锁定。|タップで切替。詳細で強さ、確率、ロックを設定します。|스텝을 눌러 전환하세요. 세부 정보에서 세기, 확률, 잠금을 설정하세요.|Tippe auf einen Schritt. Stärke, Wahrscheinlichkeit und Sperre stehen in den Details.
`);

dictionary(`
musicDemo|Demo|Demo|Démo|Demo|示例|デモ|데모|Demo
demoTip|Prova Generator, Sequencer e Drum Machine su un nuovo banco. Premi Genera per cambiare le note o tocca un passo per modificarlo.|Try Generator, Sequencer and Drum Machine on a new desk. Generate notes or tap a step to edit.|Essayez les trois instruments dans une nouvelle session. Générez des notes ou modifiez un pas.|Prueba los tres instrumentos en un banco nuevo. Genera notas o edita un paso.|在新工作台试用三种乐器。可生成音符或点按步进行编辑。|新しいスタジオで3つの楽器を試します。生成やステップの編集ができます。|새 작업대에서 세 악기를 사용하세요. 음표를 생성하거나 스텝을 편집할 수 있습니다.|Drei Instrumente auf neuer Arbeitsfläche testen. Noten erzeugen oder Schritte bearbeiten.
guestDemo|La demo sostituisce il banco temporaneo dell’ospite.|The demo replaces your temporary guest desk.|La démo remplace le projet invité temporaire.|La demo reemplaza el banco temporal de invitado.|示例将替换访客的临时工作台。|ゲストの一時的な作業内容が置き換わります。|임시 게스트 작업대가 교체됩니다.|Die Demo ersetzt den temporären Gastbereich.
h8|Apri Demo per provare le sequenze. Il rombo porta la ricetta al sequencer, il quadrato porta le note all’oscillatore. Doppio clic sul titolo per ingrandire.|Open Demo to try sequences. Diamonds connect generators, squares carry notes. Double-click a title to zoom.|Ouvrez Démo. Losanges pour la génération, carrés pour les notes. Double-clic sur un titre pour zoomer.|Abre Demo. Rombos para secuencias y cuadrados para notas. Doble clic en el título para ampliar.|打开示例。菱形传输序列，方形传输音符。双击标题放大。|デモを開く。ひし形はシーケンス、四角は音符。タイトルをダブルクリックで拡大。|데모를 여세요. 마름모는 시퀀스, 사각형은 음표입니다. 제목을 두 번 눌러 확대하세요.|Demo öffnen. Rauten übertragen Sequenzen, Quadrate Noten. Doppelklick auf Titel zum Vergrößern.
h9|La nuvola salva una copia del loop. La cartella importa, esporta e recupera le sequenze. Scegli un nome diverso per ogni variante.|The cloud saves a loop copy. The folder imports, exports and recalls sequences. Name each variation.|Le nuage copie la boucle. Le dossier permet d’importer, exporter et rappeler les séquences.|La nube guarda una copia del bucle. La carpeta importa, exporta y recupera secuencias.|云图标保存循环副本。文件夹可导入、导出和调用序列。|雲でループを保存。フォルダでシーケンスの読み込み・書き出し。|구름으로 루프를 저장하고 폴더에서 가져오거나 내보내세요.|Wolke speichert den Loop, Ordner lädt und exportiert Sequenzen.
`);
dictionary(`
copyLoop|Copia|Copy|Copier|Copiar|复制|コピー|복사|Kopieren
pasteLoop|Incolla come loop|Paste as loop|Coller en boucle|Pegar como bucle|粘贴为循环|ループとして貼付|루프로 붙여넣기|Als Loop einfügen
`);

dictionary(`
transpose|Trasponi|Transpose|Transposer|Transponer|移调|移調|조옮김|Transponieren
`);

dictionary(`
explainTerm|Che cosa significa «@0»?|What does “@0” mean?|Que signifie « @0 » ?|¿Qué significa «@0»?|“@0”是什么意思？|「@0」とは？|‘@0’이란?|Was bedeutet „@0“?
tip_density|Al 50% ogni nuovo passo ha una possibilità su due di suonare.|At 50%, each new step has a one-in-two chance of sounding.|À 50 %, chaque nouveau pas a une chance sur deux de sonner.|Al 50 %, cada paso nuevo tiene una posibilidad entre dos de sonar.|50% 时，每个新生成的步有一半的概率发声。|50% なら、新しいステップごとに半分の確率で音が鳴ります。|50%면 새 스텝마다 소리가 날 확률이 절반이에요.|Bei 50 % erklingt jeder neue Schritt mit 50 % Wahrscheinlichkeit.
tip_variation|Probabilità di riscrivere ogni passo libero.|Chance of rewriting each unlocked step.|Probabilité de réécrire chaque pas libre.|Probabilidad de reescribir cada paso libre.|每个未锁定的步被重写的概率。|各ステップを作り直す確率。ロックした位置はそのまま。|잠그지 않은 각 스텝을 다시 만들 확률입니다.|Wahrscheinlichkeit, einen freien Schritt neu zu erzeugen.
tip_rootKey|La nota da cui parte la scala.|The starting note of the scale.|La note de départ de la gamme.|La nota de partida de la escala.|音阶的起始音。|音階の基準になる音です。|음계의 기준이 되는 음입니다.|Der Grundton der Tonleiter.
tip_scaleName|Le note disponibili. Tocca i tasti per sceglierle.|Available notes. Tap keys to choose them.|Notes disponibles. Touche les notes pour les choisir.|Notas disponibles. Toca las teclas para elegirlas.|点按琴键选择可用音。|使う音をキーで選べます。|건반을 눌러 사용할 음을 고르세요.|Tippe auf die Tasten, um die verfügbaren Töne zu wählen.
tip_register|Dal suono più grave al più acuto.|From the lowest to the highest note.|De la note la plus grave à la plus aiguë.|De la nota más grave a la más aguda.|从最低音到最高音。|一番低い音から一番高い音まで。|가장 낮은 음부터 가장 높은 음까지.|Vom tiefsten bis zum höchsten Ton.
tip_steps|Conta anche le pause.|Rests count as steps too.|Les silences comptent aussi.|Los silencios también cuentan.|休止符也占一步。|休符も 1 ステップです。|쉼표도 한 스텝이에요.|Auch Pausen zählen mit.
tip_velocity|Quanto forte suoni. Limiti uguali danno colpi uniformi.|How hard you play. Equal limits give even hits.|Force de frappe. Limites égales, force constante.|Fuerza del toque. Límites iguales dan golpes uniformes.|演奏力度。上下限相同，力度就固定。|音の強さ。上下限が同じなら一定です。|연주 세기입니다. 두 값이 같으면 일정해요.|Anschlagstärke. Gleiche Grenzen ergeben gleich starke Töne.
tip_autoLoop|A ogni giro varia la frase precedente. I blocchi restano.|Each loop varies the last phrase. Locks stay in place.|Chaque tour fait varier la phrase précédente en gardant les verrous.|Cada vuelta varía la frase anterior y respeta los bloqueos.|每次循环都变化上一乐句，保留锁定的步。|毎周、ロックした音を残して前のフレーズを変化させます。|매번 잠근 음은 그대로 두고 이전 프레이즈를 바꿔요.|Jeder Durchlauf variiert die vorige Phrase. Sperren bleiben erhalten.
tip_chance|A ogni giro si decide se suonare questo colpo.|Each loop decides whether this hit plays.|À chaque tour, le hasard décide si ce coup sonne.|En cada vuelta se decide si suena este golpe.|每轮重新决定是否敲响这一拍。|毎周、この打音を鳴らすか決まります。|이 타격을 울릴지 매번 결정해요.|Jede Runde entscheidet der Zufall über diesen Schlag.
tip_pan|Sposta il suono. A zero è al centro.|Move the sound. Zero is center.|Déplace le son. Zéro le centre.|Mueve el sonido. Cero lo centra.|调整声像。零为居中。|音の位置を調整。0 が中央です。|소리의 위치를 조절해요. 0이 중앙입니다.|Verschiebt den Klang. Null ist die Mitte.
tip_midiHint|Il kit usa questa percussione se scegli «Segui la sequenza».|The kit uses this drum when set to follow the sequence.|Le kit utilise ce son quand il suit la séquence.|El kit usa este sonido al seguir la secuencia.|鼓组跟随序列时使用此音色。|シーケンスに従うときに使う打楽器です。|시퀀스를 따를 때 키트가 쓸 소리입니다.|Folgt das Kit der Sequenz, nutzt es diesen Klang.
`);

dictionary(`
soundModule|Sound Module|Sound Module|Module sonore|Módulo de sonido|音源模块|音源モジュール|사운드 모듈|Klangmodul
miniKeys|Tastierina|Mini keyboard|Mini-clavier|Miniteclado|迷你键盘|ミニ鍵盤|미니 건반|Mini-Keyboard
desc_soundModule|128 timbri GM per sequencer e tastierina.|128 GM sounds for sequencers and keyboards.|128 sons GM pour séquenceur et clavier.|128 sonidos GM para secuenciador y teclado.|适用于音序器和键盘的 128 种 GM 音色。|シーケンサーと鍵盤用のGM音色128種。|시퀀서와 건반용 GM 음색 128개.|128 GM-Klänge für Sequenzer und Keyboard.
desc_miniKeys|Suona un modulo o un oscillatore con i tasti.|Play a module or oscillator with the keys.|Jouez d’un module ou oscillateur au clavier.|Toca un módulo u oscilador con las teclas.|用琴键演奏音源或振荡器。|鍵盤で音源やオシレーターを演奏。|모듈이나 오실레이터를 연주하세요.|Modul oder Oszillator mit Tasten spielen.
tune|Accordatura|Tuning|Accordage|Afinación|调音|調律|조율|Stimmung
gmBank|Cartuccia|Cartridge|Cartouche|Cartucho|音色库|カートリッジ|카트리지|Modulbank
gmVoice|Timbro|Sound|Son|Timbre|音色|音色|음색|Klang
keyOctave|Ottava|Octave|Octave|Octava|八度|オクターブ|옥타브|Oktave
bankLoading|Caricamento…|Loading…|Chargement…|Cargando…|加载中…|読み込み中…|불러오는 중…|Lädt…
bankError|Caricamento fallito · Riprova|Load failed · Retry|Échec · Réessayer|Error · Reintentar|加载失败 · 重试|読込失敗 · 再試行|로드 실패 · 재시도|Ladefehler · Erneut versuchen
`)
dictionary(`
jumps|Intervalli|Intervals|Intervalles|Intervalos|音程|音程|음정|Intervalle
freedom|Libertà|Freedom|Liberté|Libertad|自由度|自由度|자유도|Freiheit
`);

dictionary(`
tip_jumps|0 ripete la nota. 1 passa alla vicina.|0 repeats the note. 1 moves one scale step.|0 répète la note. 1 passe à la voisine.|0 repite la nota. 1 va a la vecina.|0 重复音符。1 移动一个音级。|0 は同音。1 は隣の音。|0은 반복, 1은 이웃 음입니다.|0 wiederholt den Ton. 1 geht zum Nachbarton.
tip_freedom|A zero segui la curva. Alza per allontanarti.|At zero, follow the curve. Raise to wander.|À zéro, suivez la courbe. Augmentez pour dévier.|A cero sigue la curva. Sube para alejarte.|零时沿曲线，增大可偏离。|0 で曲線通り。上げると広がる。|0은 곡선을 따르고 올리면 퍼집니다.|Bei null der Kurve folgen. Höher streut stärker.
noWeights|Alza almeno una barra per ogni grafico. Verifica gli intervalli.|Raise a bar in each chart. Check intervals.|Relevez une barre par graphique. Vérifiez les intervalles.|Sube una barra por gráfico. Revisa los intervalos.|每张图至少调高一栏。检查音程。|各グラフの棒を1つ以上上げ、音程を確認。|그래프마다 막대를 하나 이상 올리고 음정을 확인하세요.|Je Diagramm einen Balken anheben. Intervalle prüfen.
`);
