"""일본어 글꼴 추리기. src/words/*.txt의 일본어를 고쳤으면 다시 돌린다.

  pip install fonttools brotli
  python3 tools/japanese.py ZenMaruGothic-Medium.ttf

원본은 Google Fonts의 Zen Maru Gothic(OFL, src/assets/zenmaru-OFL.txt). 게임에서 쓰는 글자만 담는다.
"""
import sys
from pathlib import Path
from fontTools import subset

root = Path(__file__).resolve().parent.parent
words = ''.join(line.split('|')[2] for file in (root / 'src/words').glob('*.txt') for line in file.read_text('utf8').splitlines() if line.count('|') == 2)
letters = sorted({c for c in words + '日本語' if ord(c) > 0x2FFF} | set('-「」'))
out = root / 'src/assets/zenmaru-part.woff2'
subset.main([sys.argv[1], '--text=' + ''.join(letters), '--flavor=woff2', '--layout-features=', '--no-hinting', '--desubroutinize', '--name-IDs=0,1,2,13,14', f'--output-file={out}'])
print(len(letters), '자', out.stat().st_size, '바이트')
