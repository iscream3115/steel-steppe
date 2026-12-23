# 배포본 만들기:  python tools/build.py
# dist/SteelSteppe 에 게임 실행에 필요한 파일만 모으고 zip 으로 묶는다
import os, shutil, zipfile
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(R, 'dist'); O = os.path.join(D, 'SteelSteppe')
if os.path.isdir(O): shutil.rmtree(O)
os.makedirs(os.path.join(O, 'js'))
for f in ['index.html', 'style.css', 'NOTICE.txt']: shutil.copy2(os.path.join(R, f), O)
for f in sorted(os.listdir(os.path.join(R, 'js'))):
    if f.endswith('.js'): shutil.copy2(os.path.join(R, 'js', f), os.path.join(O, 'js'))
open(os.path.join(O, 'README_KR.txt'), 'w', encoding='utf-8-sig').write('강철 초원 (Steel Steppe)\r\n\r\n1. 압축을 모두 풉니다. 압축 파일 안에서 바로 열면 실행되지 않습니다.\r\n2. index.html 을 더블클릭합니다. 크롬이나 엣지 최신판을 권합니다. 설치와 인터넷 연결은 필요 없습니다.\r\n3. 화면이 느리면 메뉴에서 그래픽 품질을 낮추세요. 조작법은 게임 안에서 F1 을 누르면 나옵니다.\r\n')
Z = os.path.join(D, 'SteelSteppe.zip')
with zipfile.ZipFile(Z, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for b, _, fs in os.walk(O):
        for f in fs: p = os.path.join(b, f); z.write(p, os.path.relpath(p, D))
print(Z, round(os.path.getsize(Z) / 1e6, 1), 'MB')
