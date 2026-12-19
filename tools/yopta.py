#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""YoptaScript <-> JavaScript. Без зависимостей, чтобы сборка forum.html шла одной командой python.

Словарь — из https://github.com/samgozman/YoptaScript (MIT, © samgozman и контрибьюторы).
В отличие от замены «слов по тексту», здесь есть настоящий лексер: строки, шаблонные строки,
комментарии и регулярки не трогаются, переводятся только слова и операторы кода.
Поэтому русский текст интерфейса («есть», «типа», «фон»…) в строках остаётся как был.

  python tools/yopta.py to-yopta  файл.js      > файл.yopta
  python tools/yopta.py to-js     файл.yopta   > файл.js
  python tools/yopta.py check     файл.js ...  # JS -> йопта -> JS, токены должны совпасть

Плейсхолдеры сборки {{inc:…}} и {{img:…}} проходят насквозь как есть.
Не переводятся (в словаре они есть, но ломают соседние токены): function*, yield*, составные
операторы (+=, =>, !=, !==, >>, …) и всё, чего в словаре нет — это остаётся обычным JS.
"""
import re
import sys

# ---------------------------------------------------------------- словарь слов
# «js  йопта» — первое написание для js-слова считается основным, остальные принимаются при обратном переводе.
_WORDS = """
break харэ
case лещ
case аеслинайду
catch гоп
catch аченетак
catch аченитак
catch ачёнетак
continue двигай
debugger логопед
delete ёбнуть
delete ебнуть
do крч
else иливжопураз
finally тюряжка
for го
function йопта
if вилкойвглаз
in чоунастут
default пахану
default апохуй
default наотыбись
instanceof шкура
new гыйбать
new захуярить
return отвечаю
yield поебалу
switch естьчо
this тырыпыры
throw пнх
try хапнуть
try побратски
try пабрацки
try пабратски
typeof чезажижан
var гыы
let участковый
void куку
while потрещим
with хзйопт
Abstract Говнойбать
abstract говнойбать
Boolean Пацан
boolean пацан
Byte Семка
byte семка
Char Эээ
char эээ
class клёво
class клево
Const ЯсенХуй
const ясенХуй
Double Двойные
double двойные
Enum Еээ
enum еээ
extends батя
final бачок
Float Плавник
float плавник
goto пиздуй
implements силикон
import спиздить
Int Хуйня
int хуйня
interface хуёво
interface хуево
Long Колонна
long колонна
native чорт
package клеёнка
package клеенка
private мой
protected подкрыша
public ебанное
Short Пипин
short пипин
static попонятия
super яга
synchronized вписон
throws плюнуть
transient ахз
volatile вписос
null нуллио
null порожняк
NaN нихуя
undefined неибу
true трулио
true чётко
true четко
true чотко
false нетрулио
false пиздишь
false нечётко
false нечетко
false нечотко
eval ебал
document ксива
captureEvents зафотатьШняги
createAttribute намутитьЯжку
createDocumentFragment намутитьКусокМалявы
createEvent намутитьШнягу
createNodeIterator намутитьГовнодыратор
createRange намутитьОпапа
createTextNode намутитьМалявуГовнодскую
createTouch намутитьЛеща
createElement намутитьЛошка
createTreeWalker намутитьБуратино
elementFromPoint терпилаИзПараши
elementsFromPoint терпилыИзПараши
enableStyleSheetsForSet намутитьСтруйкуДляХабара
getAnimations вычислитьДвижуху
getElementsByClassName вычислитьТерпилПоКлассу
getElementsByTagName вычислитьТерпилПоТегу
importNode влабазУзел
registerElement зашитьДело
releaseCapture зафотатьХуякХуяк
getElementById вычислитьЛохаПоНомеру
querySelector хулиВыёбываешься
querySelector хулиВыебываешься
querySelectorAll хулиТутВсеВыёбываются
querySelectorAll хулиТутВсеВыебываются
createExpression намутитьБазар
evaluate заценить
clear урыть
close завали
execCommand идиРаботайБля
getElementsByName вычислитьТерпилПоИмени
getSelection сестьНаДваСтула
hasFocus имеетЧёткость
hasFocus имеетЧеткость
hasFocus имеетЧоткость
open отрыть
queryCommandEnabled хулиЧикаДоступная
queryCommandState хулиЧикаОтдыхает
queryCommandSupported хулиЧикаБезАйфона
queryCommandIndeterm хулиЧикаОйВсё
queryCommandIndeterm хулиЧикаОйВсе
queryCommandValue хулиЧикаВалио
write малява
writeln малявагоп
characterSet слышТыЧоЁба
characterSet слышТыЧоЕба
charset слышЁба
charset слышЕба
contentType ухтыжёптыжТипчик
contentType ухтыжептыжТипчик
doctype типКсивы
documentElement ксиваТерпилы
documentURI ксиваНаХате
domConfig чёткоДерзко
domConfig четкоДерзко
domConfig чоткоДерзко
hidden кроить
inputEncoding эйтыэтоПиздиш
pointerLockElement тырколкуНаАнусТерпилы
scrollingElement намазиТерпила
timeline всяЖиза
visibilityState мутныйСюжет
children пездюки
firstElementChild первыйПездюкШняги
lastElementChild последнийПездюкШняги
childElementCount моиШняжныеПездюки
activeElement активнаяШняга
alinkColor петухЗоныКрасиво
anchors якоряЁпт
anchors якоряЕпт
bgColor охуеннаяЖопа
body висяк
cookie семки
defaultView моргалаВыколю
designMode хуйРисуйМод
dir буратино
domain домойБлядь
embeds мразоты
forms еблища
head залупка
height длинный
images мазни
lastModified когдаПетухомСтал
linkColor зонаКрасиво
links зоны
location райончик
plugins выебоны
readyState газуемБля
referrer корешСтарый
scripts гыебаты
title вася
URL хата
vlinkColor когдаОткинулсяПослеЗоны
width жирный
value валио
onafterscriptexecute послеВыполненияЙопты
onbeforescriptexecute доВыполненияЙопты
oncopy какВсунул
oncut какВысунул
onpaste какВставил
onselectionchange покаДваСтулаМахнуть
onfullscreenchange покаЕбальникПоказал
onwheel какНаХуюВертел
onabort когдаУронилМыло
onblur опаНичотка
onerror наПапандос
onfocus опаЧотка
oncancel покаТруханул
onchange опаЧозанахуй
onclick какПырну
onclose ебалоОфф
oncontextmenu какПоЛбуЁбну
oncontextmenu какПоЛбуЕбну
ondblclick какПырнуДваждыНахуй
ondrag опаОчкоДёрнул
ondrag опаОчкоДернул
ondragend покаХарэОчкоДёргать
ondragend покаХарэОчкоДергать
ondragenter покаДёргалкаНарисовалась
ondragenter покаДергалкаНарисовалась
ondragexit анусСебеДёрниПёс
ondragexit анусСебеДерниПес
ondragleave покаДергунСлинял
ondragover покаДёрнулПодошла
ondragover покаДернулПодошла
ondragstart покаДёрнулКмон
ondragstart покаДернулКмон
ondrop опаМабилкаЁбнулась
ondrop опаМабилкаЕбнулась
oninput покаЭйтыэтоПишибля
oninvalid гыйбатьИнвалидНахуй
onkeydown гыйбатьЛещДаун
onkeypress гыйбатьВмялЛеща
onkeyup гыйбатьЛещАут
onloadstart покаНесуСемки
onmousedown всунулНаРайоне
onmouseenter вошёлНаРайон
onmouseenter вошелНаРайон
onmouseleave съебалсяИзРайона
onmousemove хожуПоРайону
onmouseout покаТырколкаСъебала
onmouseover покаТырколкаПодошла
onmouseup вынулНаРайоне
onmousewheel вертелНаРайоне
onpause покаСтопэ
onplay покаЖиви
onplaying покаЖивой
onpointerdown покаТыркнулДауна
onpointermove покаХожуТырколйПоРайону
onpointerup покаТыркнулАута
onpointercancel покаСтрелаТруханула
onpointerover покаСтрелаПодошла
onpointerout покаСтрелаСъебала
onpointerenter покаСрелкаНарисовалась
onpointerleave покаСтрелаСлиняла
onprogress покаМатаетсяСрок
onreset покаПравим
onscroll покаКолесим
onseeked когдаОбоссал
onseeking когдаОбоссался
onselect опаДваСтула
onshow опаТуса
onsort опаСидор
onstalled опаНефартануло
onsubmit опаХуйВГовне
onsuspend опаПодфартило
ontimeupdate опаНуЭтоКогдаЭто
onvolumechange покаТишеБудь
ontouchcancel покаЛещТруханул
ontouchend покаЛещКончил
ontouchmove опаДвигайОтСюдаЛещ
ontouchstart опаЩаЛещаПоЩамДам
onwaiting покаМотаюСрок
window ебало
closed завалено
console красноглазое
controllers мусора
crypto пиздишбля
devicePixelRatio типАйфона
dialogArguments тыэтаТавоэта
frameElement кадрОпущенный
frames кадры
fullScreen воВсёЕбало
fullScreen воВсеЕбало
history фон
innerHeight внутриДлинный
innerWidth внутриЖирный
length писькомер
location белыйЛебедь
name погоняло
navigator главпетух
opener открывашка
outerHeight вокругДлинные
outerWidth вокругЖирные
pageXOffset статьяПоЭксу
pageYOffset статьяПоУгам
sessionStorage хабрИзОтсидки
parent родаки
returnValue ответитьЗаВалио
performance сестьНахуй
screen всёЕбало
screen всеЕбало
screenX всёЕбалоПоЭксу
screenX всеЕбалоПоЭксу
screenY всёЕбалоПоУгам
screenY всеЕбалоПоУгам
scrollbars колеситьПоПивларькам
scrollMaxX колеситьПоГлавЭксу
scrollMaxY колеситьПоГлавУгам
scrollX колеситьПоЭксу
scrollY колеситьПоУгам
self пельмень
sidebar стенкаЙбать
top КрышаЙбать
addEventListener добавитьВертухай
alert шухер
blur размытьЕбало
cancelIdleCallback харэПиздеть
clearInterval отсидетьСизо
clearTimeout отсидетьСрок
confirm канает
dispatchEvent послатьНахуйШнягу
dump мусорка
find сигиЕсть
focus хуёкус
focus хуекус
getAttention посвистеть
getComputedStyle нассыМнеВалиоСтруйкой
matchMedia феняНаШару
maximize распидорась
minimize спидорась
moveBy щаТяПодвину
moveTo нахуйЭтоТуда
openDialog побазарить
postMessage намутитьКсиву
print наПечать
prompt поясниЗаБазар
removeEventListener урытьВертухая
resizeBy распидораситьПоХуйне
resizeTo распидораситьОтносительно
scroll колесить
scrollBy колеситьНа
scrollByLines колеситьНаЛинии
scrollByPages колеситьНаМалявах
scrollTo колеситьНахуйНа
setInterval посетитьСизо
setResizable датьПопидорасить
setTimeout получитьСрок
sizeToContent ухтыжёптыжбляПодгони
sizeToContent ухтыжептыжбляПодгони
stop стопээ
Promise СловоПацана
updateCommands новыйАйфонДляЧики
onbeforeunload покаСемкиКрутятся
ondevicelight покаХуйДлинный
onhashchange покаШнягаИзменяет
oninstall покаХуйСтоитКакКолонна
onload опаСемкиНесу
onoffline покаОффнусь
ononline опаТутачки
onpagehide покаКсиваНаМалине
onpageshow опаКсивуПоказал
onpaint опаНарисовался
onpopstate покаИсторияМаляется
onstorage опаХабар
onunload опаСемкиКрутятся
baseURI наХатеТип
baseURIObject мразотыНаХатеКрч
childNodes пездюкГовнод
firstChild первыйПездюк
lastChild последнийПездюк
nextSibling следующийПездюк
nodeName погонялоПездюка
nodeType типичныйПездюк
nodeValue валиоПездюка
ownerDocument главныйАвторитет
parentNode братишка
parentElement братишкаЭлемент
previousSibling старыйПездюк
textContent ухтыжёптыжМалява
textContent ухтыжептыжМалява
appendChild заделатьПездюка
cloneNode клонГовнод
compareDocumentPosition сравниСтатусМалявы
contains яТвойОтецЕбуОвец
getRootNode дайБатеГовнод
hasChildNodes батяИмеетПездюков
insertBefore вставитьПездюкаДо
isDefaultNamespace деткаТыПростоКосмос
isEqualNode эквалиоГовнод
normalize нормандэ
removeChild уебатьПездюка
replaceChild сделатьАборт
prototype проточелик
fromCharCode хуйняИзЁба
fromCharCode хуйняИзЕба
fromCodePoint хуйняИзЭтоТуданахНутыпоэл
raw полоса
charAt обаЁба
charAt обаЕба
charCodeAt обаЁбаХуйня
charCodeAt обаЕбаХуйня
codePointAt хуйняНутыпоэлОткуда
concat заебеньВсе
includes лучшеНетВлагалищаЧемОчкоТоварища
endsWith отЗалупки
indexOf поТюряге
lastIndexOf последняяОтсидка
localeCompare сравнитьГовор
match футбик
padEnd залупныйПадик
padStart начальныйПадик
repeat непоэлПовтори
replace пивасПодмени
search семкиЕсть
slice поделитьСемки
split поделитьЯгу
startsWith начатьЗалупку
substr спиздитьМеждуБукв
substring спиздитьМеждуСтрок
toLocaleLowerCase поРайонуНеКапсом
toLocaleUpperCase поРайонуКапсом
toLowerCase неКапсом
toString поПацански
toUpperCase капсомБля
trim вырезатьОчко
trimLeft вырезатьОчкоСлева
trimRight вырезатьОчкоСправа
valueOf валиоОф
anchor якорьЁпт
anchor якорьЕпт
big большойЁпт
big большойЕпт
bold жирныйЁпт
bold жирныйЕпт
fixed ПМС
fontcolor говномПоСтенеКрасиво
fontsize говномПоСтенеСочно
italics понаехавший
link зона
small малорик
strike въебиОчко
currentTransform этотЕбальник
direction лесТам
filter фильтруй
font говномПоСтене
fillStyle кончитьСтруйкой
globalAlpha главныйАльфач
imageSmoothingEnabled включитьРазмытиеЕбала
lineCap выбратьКонец
lineDashOffset пятнистыйХуй
lineJoin формаШишкана
lineWidth толщинаХуя
miterLimit скрестимСтруйки
shadowBlur наняРазмытьЕбало
shadowColor наняКрасиво
shadowOffsetX наняХатаПоЭксу
shadowOffsetY наняХатаПоУгам
strokeStyle стильНаколок
textAlign выровнитьБазар
textBaseline поставитьБазар
addHitRegion создатьПроблемы
getContext снятьСкальп
arc прогиб
arcTo прогибНа
bezierCurveTo кривоНахуй
clearHitRegions убитьПроблему
clearRect урытьШкаф
clip запретка
closePath тупикНахуй
createImageData намутитьМазнюЙопта
createLinearGradient намутитьЧоткуюМазнюПодливой
createPattern намутитьТипчика
createRadialGradient намутитьПоКругуМазнюПодливой
ellipse очко
fill обкончать
fillRect обкончатьДоску
fillText обкончатьБуквы
getImageData чоТутНамалёвано
getImageData чоТутНамалевано
getLineDash сококПятен
isPointInPath естьЛиКуполаНаГруди
isPointInStroke естьЛиКуполаНаНаколках
lineTo прямоНахуй
measureText вместитьБазар
moveTo щемитьНа
putImageData намалюйЧоТут
quadraticCurveTo криваяЗавелаНахуй
rect доска
removeHitRegion избавитьсяОтПроблемы
resetTransform поправитьЕбальник
restore выздоравливай
rotate вертетьНаХую
save схоронить
scale чётчеНа
scale четчеНа
scale чотчеНа
scrollPathIntoView колеситьПоДорогеНахуй
setLineDash заебенитьПятнистыйХуй
setTransform перекоситьЕбальник
stroke наколка
strokeText текстНаколки
transform перекосить
translate дисюдаПиксел
EPSILON ХУЕПСИЛОН
MAX_SAFE_INTEGER ЛУЧШИЙ_ГАНДОН
MAX_VALUE ОХУЕННОЕ_ВАЛИО
MIN_SAFE_INTEGER ХУЁВЫЙ_ГАНДОН
MIN_SAFE_INTEGER ХУЕВЫЙ_ГАНДОН
MIN_VALUE ХУЁВОЕ_ВАЛИО
MIN_VALUE ХУЕВОЕ_ВАЛИО
NEGATIVE_INFINITY НИХУЯ_ДОХУЯ
POSITIVE_INFINITY ОХУЕТЬ_ДОХУЯ
isFinite оноКонченое
isInteger этоХуйня
isNaN этоНихуя
isSafeInteger этоОхуеннаяХуйня
parseFloat шнырятьПоПлавникам
parseInt шнырятьПоКарманам
toExponential наХуекспоненту
toFixed наПМС
toLocaleString кПацанамНаРайоне
toPrecision кЧёткости
toPrecision кЧеткости
toPrecision кЧоткости
assert найтиСтукача
count которыйСрок
dirxml йбатьБуратиноНахуй
error папандос
group банда
groupCollapsed свернутьБанду
groupEnd съебатьсяИзБанды
info инфо
log чмо
profile личка
profileEnd вЛичкуПрописали
table таблом
time срок
timeEnd конецСрока
timeStamp началоСрока
trace складЧмошников
warn тыЭтоНуЭто
XMLHttpRequest запросПоЩам
onreadystatechange опаГотовЙоптЧозанахуй
timeout длительностьСрока
upload заебенить
withCredentials зашкварить
abort уронилМыло
getResponseHeader дайКепарикПолосатого
send всёПиздуй
send всеПиздуй
XMLHttpRequestEventTarget запросСоШнягойПоЩам
EventTarget очкоНаПрицеле
loadstart началТаскатьСемки
progress сколькоСемокДонёс
progress сколькоСемокДонес
load нестиСемки
loadend семкиДонёс
loadend семкиДонес
readystatechange готовЙоптЧозанахуй
Array Помойка
from спиздитьИз
isArray этоПомойка
of сашаГрей
copyWithin вынестиГовно
entries вычислитьЛохов
every пошерстим
findIndex найдиБомжа
forEach пероПодРебро
join вписаться
keys отмычки
map засратьВсё
map засратьВсе
pop попка
push пупок
reduce редиска
reduceRight редискаПравая
reverse шухильмеМухильме
toReversed такогоЖеНоРаком
shift первыйБачок
splice въебатьГовна
toSpliced дайГовноёба
toSpliced дайГовноеба
sort сидор
toSorted дайСидора
some нарываешься
unshift верниБачок
values валиоси
Math Гопец
Math Ботан
Math Батан
Math Очканавт
Math Очконавт
E ГОПСПАНЕНТА
LN10 ГОПОРИФМ10
LN2 ГОПОРИФМ2
LOG10E СЛОЖНЫЙ_ГОПОРИФМ10
LOG2E СЛОЖНЫЙ_ГОПОРИФМ2
PI ПИЗДЕЦ
SQRT1_2 сквиртНаПолшишечки
SQRT2 двойнойСквирт
abs абсолютли
acos агопосинус
acosh агопосинусКупчинский
asin агопинус
asinh агопинусКупчинский
atan агопангенс
atan2 агопангенсПо2
atanh агопангенсКупчинский
cbrt кубоСквирт
ceil чирикГони
clz32 поводырь32петухов
cos гопосинос
cosh гопосиносКолпинский
exp гопспанента
expm1 топГопспонента
floor бабкиГони
fround мелочьТожеГони
hypot вКореньЗыришь
imul петухПетухаВидитИздалека
log10 гопорифмПо10
log1p чистыйГопорифмПо1
log2 гопорифмПо2
max хуйло
min хуйчик
pow гопень
random шара
round подрезать
sign сиськи
sin гопинус
sinh гопинусКолпинский
sqrt сквирт
tan гопангенс
tanh гопангенсКолпинский
trunc верниЧирик
RegExp фильтруйБазар
input тыЭтоПишибля
flags флагМнеВанус
global глобалкаЙопта
ignoreCase игнорщикЕбаный
multiline стулБезПик
source обоснуй
sticky петухОпущенный
unicode хуйняНахуй
lastIndex доКонцаОтсидки
exec работайМразь
test ответыБудутЭээ
async ассо
await сидетьНахуй
resolveAfter2Seconds паруСекНеГомосек
AsyncFunction АссоЙопта
all пацанСделал
then атоэто
race пацанСказал
reject пацанЗабыл
resolve щащаНамутитьКактоНадо
Object Петух
Object Кент
constructor стрельнутьБычки
assign тащиВсёНаХату
assign тащиВсеНаХату
create намутить
defineProperties ващеЧоткиеЧелики
defineProperty вотЭтоЗаебись
freeze датьЛеща
getOwnPropertyDescriptor вычислиЕблоКрысы
getOwnPropertyDescriptors вычислиСходкуКрыс
getOwnPropertyNames вычислиПогонялаКрыс
getOwnPropertySymbols выучиАлфавитМразь
getPrototypeOf чоЗаПроточелик
isExtensible жратьБудешь
isFrozen далЛеща
isSealed теЧоЕбалоРазбить
hasOwnProperty соСвоейТемой
isPrototypeOf чейПроточелик
propertyIsEnumerable лютаяТема
unwatch съебись
watch смотрюСюда
seal сдохниНахуй
setPrototypeOf замутитьПроточелика
module братва
exports предъявляет
export предъява
global общак
"""

# ---------------------------------------------------------------- словарь знаков
# Для вывода берётся первое написание, при чтении принимаются все.
_SYMS = [
    ("{", "жЫ"), ("}", "есть"),
    ("==", "эквалио"), ("==", "однахуйня"), ("==", "ровно"), ("==", "типа"), ("==", "блясука"),
    ("===", "чёткоровно"), ("===", "блябуду"), ("===", "четкоровно"), ("===", "чоткоровно"), ("===", "конкретно"),
    (">=", "поцик"), ("<=", "поц"),
    ("&&", "ичо"), ("||", "иличо"),
    (">", "пизже"), ("<", "хуёвей"), ("<", "хуевей"),
    ("=", "сука"), ("=", "внатуре"),
    (";", "нах"), (";", "нахуй"), (";", "бля"),
    ("!", "чобля"),
    ("++", "плюсуюНа"), ("--", "слилсяНа"),
]

FWD = {}       # js-слово -> основное йопта-слово
REV = {}       # йопта-слово -> js-слово
for _line in _WORDS.strip().splitlines():
    _js, _yp = _line.split()
    FWD.setdefault(_js, _yp)
    REV.setdefault(_yp, _js)

SYM_FWD = {}
SYM_REV = {}
for _s, _y in _SYMS:
    SYM_FWD.setdefault(_s, _y)
    SYM_REV.setdefault(_y, _s)
for _y in SYM_REV:
    REV.pop(_y, None)   # слово-знак не может быть ещё и словом-словом
# слово переводим только если обратный перевод вернёт ровно его же
FWD = {j: y for j, y in FWD.items() if REV.get(y) == j}

# ---------------------------------------------------------------- лексер
_IDENT = re.compile(r"#?(?:[^\W\d]|\$)[\w$]*")
_NUM = re.compile(
    r"0[xX][\da-fA-F_]+n?|0[bB][01_]+n?|0[oO][0-7_]+n?"
    r"|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?n?"
)
_PUNCT = re.compile(
    r">>>=|\.\.\.|===|!==|\*\*=|<<=|>>=|>>>|&&=|\|\|=|\?\?=|=>|==|!=|<=|>=|&&|\|\||\?\?|\?\.(?!\d)"
    r"|\+\+|--|\+=|-=|\*=|/=|%=|&=|\|=|\^=|<<|>>|\*\*|[{}()\[\];,<>+\-*/%&|^!~?:=.@]"
)
_PLACEHOLDER = re.compile(r"\{\{(?:inc|img):[\w./-]+\}\}")
_WS = re.compile(r"\s+")
_NO_DIV_AFTER = {"return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw",
                 "case", "do", "else", "yield", "await"}
_GLUE = set("=<>!+-&|*/%^?")


def _scan_string(s, i):
    q, n, j = s[i], len(s), i + 1
    while j < n:
        c = s[j]
        if c == "\\":
            j += 2
        elif c == q:
            return j + 1
        elif c == "\n":      # незакрытая строка — не ломаемся
            return j
        else:
            j += 1
    return n


def _scan_tpl(s, i):
    """i — сразу после ` или после } закрывающей ${…}. -> (конец, открылся_ли_${)"""
    n, j = len(s), i
    while j < n:
        c = s[j]
        if c == "\\":
            j += 2
        elif c == "`":
            return j + 1, False
        elif c == "$" and s[j + 1:j + 2] == "{":
            return j + 2, True
        else:
            j += 1
    return n, False


def _scan_regex(s, i):
    n, j, cls = len(s), i + 1, False
    while j < n:
        c = s[j]
        if c == "\\":
            j += 2
            continue
        if c == "\n":
            return None
        if cls:
            if c == "]":
                cls = False
        elif c == "[":
            cls = True
        elif c == "/":
            j += 1
            while j < n and (s[j].isalpha()):
                j += 1
            return j
        j += 1
    return None


def lex(s, mode):
    """-> список [вид, текст, js_значение].
    Виды: ws, com, str, tpl, regex, num, word, sym (слово-знак/знак), punct, ph."""
    toks, i, n = [], 0, len(s)
    stack, bd = [], 0          # стек глубин для ${…} и текущая глубина скобок {}
    prev = None                # js-значение предыдущего значимого токена и его вид
    prev_kind = None

    def push(kind, text, js):
        nonlocal prev, prev_kind
        toks.append([kind, text, js])
        if kind not in ("ws", "com"):
            prev, prev_kind = js, kind

    def regex_ok():
        if prev_kind is None:
            return True
        if prev_kind in ("str", "num", "regex"):
            return False
        if prev_kind == "tpl":
            return prev == "${"          # внутри подстановки выражение только начинается
        if prev_kind == "word":
            return prev in _NO_DIV_AFTER
        return prev not in (")", "]", "}", "++", "--")

    def tpl_chunk(start, j_from):
        nonlocal bd
        end, opened = _scan_tpl(s, j_from)
        push("tpl", s[start:end], "${" if opened else "`")
        if opened:
            stack.append(bd)
            bd = 0
        return end

    while i < n:
        c = s[i]
        m = _WS.match(s, i) if c.isspace() else None
        if m:
            push("ws", m.group(), None); i = m.end(); continue
        if c == "{" and s.startswith("{{", i):
            m = _PLACEHOLDER.match(s, i)
            if m:
                push("ph", m.group(), None); i = m.end(); continue
        if c == "/" and s[i + 1:i + 2] == "/":
            j = s.find("\n", i); j = n if j < 0 else j
            push("com", s[i:j], None); i = j; continue
        if c == "/" and s[i + 1:i + 2] == "*":
            j = s.find("*/", i + 2); j = n if j < 0 else j + 2
            push("com", s[i:j], None); i = j; continue
        if c in "'\"":
            j = _scan_string(s, i)
            push("str", s[i:j], s[i:j]); i = j; continue
        if c == "`":
            i = tpl_chunk(i, i + 1); continue
        if stack and bd == 0 and c == "}":
            toks.append(["tplend", "}", "}"])          # конец ${…}: остаётся настоящей скобкой
            bd = stack.pop()
            i = tpl_chunk(i + 1, i + 1)                # дальше снова текст шаблона (может открыть новую ${)
            continue
        if c == "/" and regex_ok():
            j = _scan_regex(s, i)
            if j:
                push("regex", s[i:j], s[i:j]); i = j; continue
        if c.isdigit() or (c == "." and s[i + 1:i + 2].isdigit()):
            m = _NUM.match(s, i)
            push("num", m.group(), m.group()); i = m.end(); continue
        m = _IDENT.match(s, i)
        if m:
            t = m.group()
            if mode == "yopta" and t in SYM_REV:
                js = SYM_REV[t]
                push("sym", t, js)
                if js == "{":
                    bd += 1
                elif js == "}":
                    bd -= 1
            else:
                js = REV.get(t, t) if mode == "yopta" else t
                push("word", t, js)
            i = m.end(); continue
        m = _PUNCT.match(s, i)
        if m:
            t = m.group()
            push("punct", t, t)
            if t == "{":
                bd += 1
            elif t == "}":
                bd -= 1
            i = m.end(); continue
        push("punct", c, c); i += 1      # что-то непонятное — пропускаем как есть
    return toks


# ---------------------------------------------------------------- перевод
def to_yopta(js):
    out, prev = [], None
    for kind, text, val in lex(js, "js"):
        conv = False
        if kind == "word":
            y = FWD.get(text)
            if y:
                text = y
        elif kind == "punct":
            y = SYM_FWD.get(text)
            if y:
                text, conv = y, True
        elif kind == "ph":
            m = re.match(r"\{\{inc:(.+)\.js\}\}$", text)
            if m:
                text = "{{inc:%s.yopta}}" % m.group(1)
        if prev is not None and prev[0] not in ("ws",) and kind != "ws" and (conv or prev[1]):
            out.append(" ")
        out.append(text)
        prev = (kind, conv)
    return "".join(out)


def to_js(src):
    out = []
    prev_kind = None
    for kind, text, val in lex(src, "yopta"):
        if kind == "word":
            text = val
        elif kind == "sym":
            text = val
            if out and prev_kind not in ("ws", None) and out[-1] and out[-1][-1] in _GLUE and text[0] in _GLUE:
                out.append(" ")
        out.append(text)
        prev_kind = kind
    return "".join(out)


def _sig(js):
    """Значимые токены + признак перевода строки перед токеном: для проверки «это тот же код»."""
    res, nl = [], False
    for kind, text, _ in lex(js, "js"):
        if kind == "ws":
            nl = nl or "\n" in text
        elif kind == "com":
            nl = nl or text.startswith("//")
        else:
            res.append((nl, text)); nl = False
    return res


def same_code(a, b):
    return _sig(a) == _sig(b)


def _main(argv):
    if len(argv) < 2 or argv[0] not in ("to-yopta", "to-js", "check"):
        print(__doc__); return 2
    cmd, files = argv[0], argv[1:]
    bad = 0
    for p in files:
        with open(p, encoding="utf-8") as f:
            src = f.read()
        if cmd == "to-yopta":
            sys.stdout.write(to_yopta(src))
        elif cmd == "to-js":
            sys.stdout.write(to_js(src))
        else:
            ok = same_code(src, to_js(to_yopta(src)))
            print(("OK   " if ok else "FAIL ") + p)
            bad += not ok
    return 1 if bad else 0


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    sys.exit(_main(sys.argv[1:]))
