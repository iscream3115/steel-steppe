# 배포본 만들기:  python tools/build.py
# dist/SteelSteppe 에 게임 실행에 필요한 파일만 모으고 zip 으로 묶는다
import os, shutil, zipfile
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(R, 'dist'); O = os.path.join(D, 'SteelSteppe')
if os.path.isdir(O): shutil.rmtree(O)
os.makedirs(os.path.join(O, 'js')); shutil.copytree(os.path.join(R, 'maps'), os.path.join(O, 'maps'))
for f in ['index.html', 'style.css', 'op.css', 'op.html', 'NOTICE.txt']: shutil.copy2(os.path.join(R, f), O)
for f in sorted(os.listdir(os.path.join(R, 'js'))):
    if f.endswith('.js'): shutil.copy2(os.path.join(R, 'js', f), os.path.join(O, 'js'))
T = [('한국어', '압축을 모두 푼 뒤 index.html 을 더블클릭합니다. 압축 파일 안에서 바로 열면 실행되지 않습니다. PC의 크롬이나 엣지 최신판을 권합니다. 설치와 인터넷 연결은 필요 없습니다. 조작법은 F1. 언어는 메뉴의 Language 에서 바꿉니다.'),
     ('English', 'Extract the whole zip, then double-click index.html. It will not run from inside the zip. Use a current version of Chrome or Edge on a PC. No installation or internet needed. Press F1 for controls. Change the language in the menu.'),
     ('Русский', 'Распакуйте весь архив и дважды щёлкните index.html. Прямо из архива игра не запустится. Нужна свежая версия Chrome или Edge на ПК. Установка и интернет не нужны. Управление: F1. Язык меняется в меню (Language).'),
     ('简体中文', '请先完整解压，再双击 index.html。直接在压缩包内打开无法运行。建议在电脑上使用最新版 Chrome 或 Edge。无需安装和联网。按 F1 查看操作。可在菜单的 Language 中更改语言。'),
     ('日本語', 'zipをすべて展開してから index.html をダブルクリックしてください。zipの中から直接開くと動きません。PCの最新版ChromeかEdgeを推奨します。インストールもネット接続も不要です。操作方法はF1。言語はメニューのLanguageで変えられます。')]
open(os.path.join(O, 'README.txt'), 'w', encoding='utf-8-sig').write('Steel Steppe\r\n\r\n' + '\r\n\r\n'.join('[' + a + ']\r\n' + b for a, b in T) + '\r\n')
Z = os.path.join(D, 'SteelSteppe.zip')
with zipfile.ZipFile(Z, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for b, _, fs in os.walk(O):
        for f in fs: p = os.path.join(b, f); z.write(p, os.path.relpath(p, D))
print(Z, round(os.path.getsize(Z) / 1e6, 1), 'MB')
