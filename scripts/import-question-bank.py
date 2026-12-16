import argparse
import json
import re
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
LINE = re.compile(r'^\s*([\d,]+)\.\s*(.*?)\s*(?:A\)\s*(.*?)\s+B\)\s*(.*?)\s+C\)\s*(.*?)\s+D\)\s*(.*?))?Answer:\s*(.*?)\s*$')
PART = re.compile(r'^Part\s+\d+:\s*(.+)$')
LEVEL = re.compile(r'^(.+):\s*(Easy|Medium|Hard)$', re.I)


def plain_text(paragraph):
    return ''.join(node.text or '' for node in paragraph.findall('.//' + W + 't')).strip()


def category_for(part):
    p = part.casefold()
    if 'countries' in p: return 'Countries & Geography'
    if 'bible' in p: return 'Bible Quiz'
    if 'history' in p: return 'World History'
    if 'world facts' in p: return 'World Facts'
    if 'riddles' in p or 'puzzles' in p: return 'Riddles & Puzzles'
    if 'office' in p: return 'Office Games'
    return part or 'General Quiz'


def clean(value):
    return re.sub(r'\s+', ' ', value or '').strip()


def main():
    parser = argparse.ArgumentParser(description='Import question and answer paragraphs from the AB Playroom Word question bank.')
    parser.add_argument('docx', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    with zipfile.ZipFile(args.docx) as archive:
        root = ET.fromstring(archive.read('word/document.xml'))

    part, topic, difficulty = '', '', 'Any'
    rows = []
    for paragraph in root.findall('.//' + W + 'body/' + W + 'p'):
        text = plain_text(paragraph)
        if not text: continue
        style = paragraph.find('./' + W + 'pPr/' + W + 'pStyle')
        style_name = style.get(W + 'val', '') if style is not None else ''
        m = PART.match(text)
        if m and style_name == 'Heading1':
            part, topic, difficulty = m.group(1), '', 'Any'
            continue
        if style_name in ('Heading2', 'Heading3'):
            level = LEVEL.match(text)
            if level:
                topic, difficulty = level.group(1).strip(), level.group(2).title()
            elif style_name == 'Heading2':
                topic = text
            continue
        m = LINE.match(text)
        if not m: continue
        number, question, a, b, c, d, raw_answer = m.groups()
        answer = clean(raw_answer)
        correct_from_letter = None
        letter = re.match(r'^([A-D])\)\s*(.*)$', answer, re.I)
        options = None
        if all(value is not None for value in (a, b, c, d)):
            options = [clean(a), clean(b), clean(c), clean(d)]
            if letter:
                correct_from_letter = ord(letter.group(1).upper()) - ord('A')
                answer = clean(letter.group(2))
        elif letter:
            answer = clean(letter.group(2))
        question = clean(question)
        if not question or not answer: continue
        rows.append({
            'id': int(number.replace(',', '')),
            'category': category_for(part),
            'topic': topic or category_for(part),
            'difficulty': difficulty,
            'text': question,
            'answer': answer,
            'options': options,
            'correctSource': correct_from_letter,
            'authoredOptions': options is not None,
        })

    pools = defaultdict(list)
    for row in rows:
        pools[(row['category'], row['topic'], row['difficulty'])].append(row['answer'])
    for row in rows:
        if row['options'] is None:
            pool = []
            for candidate in pools[(row['category'], row['topic'], row['difficulty'])]:
                if candidate.casefold() != row['answer'].casefold() and candidate.casefold() not in {x.casefold() for x in pool}:
                    pool.append(candidate)
            if len(pool) < 3:
                pool = list(dict.fromkeys(pools[(row['category'], row['topic'], row['difficulty'])] + [x['answer'] for x in rows if x['category'] == row['category']]))
                pool = [x for x in pool if x.casefold() != row['answer'].casefold()]
            row['options'] = [row['answer'], *pool[:3]]
            row['correctSource'] = 0
        else:
            if row['correctSource'] is None:
                row['correctSource'] = next((i for i, option in enumerate(row['options']) if option.casefold() == row['answer'].casefold()), 0)
            # If a source answer has extra explanatory text, align it to the literal option.
            if not row['options'][row['correctSource']].casefold() == row['answer'].casefold():
                row['answer'] = row['options'][row['correctSource']]

    for row in rows:
        del row['answer']
        row['authoredOptions'] = bool(row['authoredOptions'])
        row['correct'] = row.pop('correctSource')

    args.output.mkdir(parents=True, exist_ok=True)
    for category in sorted({row['category'] for row in rows}):
        slug = re.sub(r'[^a-z0-9]+', '-', category.casefold()).strip('-')
        category_rows = [row for row in rows if row['category'] == category]
        target = args.output / f'{slug}.json'
        target.write_text(json.dumps(category_rows, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(f'{category}: {len(category_rows):,} questions -> {target}')
    print(f'Imported {len(rows):,} questions into {args.output}')
    print(f'With document-authored options: {sum(1 for r in rows if r["authoredOptions"]):,}')
    print('Categories: ' + ', '.join(f'{name} ({sum(1 for r in rows if r["category"] == name):,})' for name in sorted({r['category'] for r in rows})))

if __name__ == '__main__':
    main()

