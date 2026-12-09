/** @jest-environment jsdom */
import fs from 'fs';
import path from 'path';

import React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';

import OpenUIBlock from './components/openui_block';
import {splitRenderableMessage} from './mermaid_rendering';
import {buildOpenUIPrompt} from './openui/library';

import {sendThreadReply} from './client';
import {toCSV} from './openui/library';

jest.mock('mermaid/dist/mermaid.esm.min.mjs', () => ({__esModule: true, default: {initialize: jest.fn(), render: jest.fn()}}));
jest.mock('./client', () => ({sendThreadReply: jest.fn().mockResolvedValue({})}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const program = 'root = Stack([t, c])\nt = Table(["월", "매출"], [["1월", 100], ["2월", 120]])\nc = BarChart("매출", ["1월", "2월"], [100, 120], "만원")';

test('openui fences become openui segments, closed or still streaming', () => {
    expect(splitRenderableMessage(`요약입니다.\n\n\`\`\`openui-lang\n${program}\n\`\`\`\n\n끝.`).map((s) => s.kind)).toEqual(['text', 'openui', 'text']);

    const streaming = splitRenderableMessage(`요약입니다.\n\n\`\`\`openui-lang\nroot = Stack([t])\nt = Table(["월"`);
    expect(streaming.map((s) => s.kind)).toEqual(['text', 'openui']);
    expect(streaming[1].content).toContain('root = Stack');

    expect(splitRenderableMessage('그냥 텍스트').map((s) => s.kind)).toEqual(['text']);
});

test('OpenUIBlock renders table and chart, and exposes source when the program is broken', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(<OpenUIBlock source={program} isStreaming={false}/>));
    expect(container.querySelectorAll('td').length).toBe(4);
    expect(container.textContent).toContain('120만원');
    expect(container.querySelector('details')).toBeNull();

    await act(async () => root.render(<OpenUIBlock source={'root = Stack([x])\nx = Nope(1)'} isStreaming={false}/>));
    expect(container.querySelector('details')).not.toBeNull();
    await act(async () => root.unmount());
});

const showcase = [
    'root = Stack([h, k1, k2, cols, tabs, acc, line, pie, plan, prog, call, tags, kv, list, code, next])',
    'h = Heading("분기 리포트")',
    'k1 = Metric("매출", "3,650만원", "+8%")',
    'k2 = Metric("이탈", "12", "-3")',
    'cols = Columns([ca, cb])',
    'ca = Card("A안", [Text("빠름")])',
    'cb = Card("B안", [Text("저렴함")])',
    'tabs = Tabs([t1, t2])',
    't1 = Tab("요약", [Text("첫 탭 내용")])',
    't2 = Tab("상세", [Text("둘째 탭 내용")])',
    'acc = Accordion([Tab("FAQ 1", [Text("답변 1")])])',
    'line = LineChart("추이", ["1월", "2월", "3월"], [Series("매출", [1, 3, 2]), Series("비용", [2, 2, 1])])',
    'pie = PieChart("비중", ["A", "B"], [30, 70])',
    'plan = Timeline("일정", [Step("준비", null, "done"), Step("실행", "진행 중", "current", "4월")])',
    'prog = Progress("완료율", 72)',
    'call = Callout("warning", "주의", "데이터는 예시입니다")',
    'tags = Tags(["긴급", "인프라"], "error")',
    'kv = KeyValue(["담당", "기한"], ["김", "6월"])',
    'list = List(["하나", "둘"], true)',
    'code = Code("make dist", "bash")',
    'next = SuggestedReplies(["더 자세히", "표로 보여줘"])',
].join('\n');

test('every component renders, tabs switch, table sorts, and suggested replies post into the thread', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(
        <OpenUIBlock
            channelID='channel'
            isStreaming={false}
            rootID='root'
            source={showcase}
        />,
    ));
    const text = container.textContent || '';
    for (const expected of ['분기 리포트', '3,650만원', 'A안', 'B안', '첫 탭 내용', 'FAQ 1', '비용', 'A · 30 (30%)', '실행', '72 / 100 (72%)', '주의', '인프라', '6월', '둘', 'make dist', '표로 보여줘']) {
        expect(text).toContain(expected);
    }
    expect(text).not.toContain('둘째 탭 내용');
    expect(container.querySelectorAll('polyline').length).toBe(2);
    expect(container.querySelector('details')?.textContent).toContain('FAQ 1');
    expect(container.textContent).not.toContain('UI 일부를 표시하지 못했습니다');

    const tab = Array.from(container.querySelectorAll('[role="tab"]')).find((item) => item.textContent === '상세') as HTMLButtonElement;
    await act(async () => tab.click());
    expect(container.textContent).toContain('둘째 탭 내용');

    const reply = Array.from(container.querySelectorAll('button')).find((item) => item.textContent === '더 자세히') as HTMLButtonElement;
    await act(async () => reply.click());
    expect(sendThreadReply).toHaveBeenCalledWith('channel', 'root', '더 자세히');
    expect(reply.disabled).toBe(true);

    await act(async () => root.render(
        <OpenUIBlock
            isStreaming={false}
            source={'root = Stack([t])\nt = Table(["이름", "점수"], [["가", 3], ["나", 10], ["다", 7]])'}
        />,
    ));
    const header = Array.from(container.querySelectorAll('th')).find((item) => item.textContent?.startsWith('점수')) as HTMLElement;
    await act(async () => header.click());
    expect(Array.from(container.querySelectorAll('tbody tr td:first-child')).map((cell) => cell.textContent)).toEqual(['가', '다', '나']);
    await act(async () => header.click());
    expect(Array.from(container.querySelectorAll('tbody tr td:first-child')).map((cell) => cell.textContent)).toEqual(['나', '다', '가']);
    await act(async () => root.unmount());
    container.remove();
});

test('toCSV escapes commas, quotes and newlines', () => {
    expect(toCSV(['a', 'b'], [['x,y', 'say "hi"'], ['line\nbreak', 3]])).toBe('a,b\n"x,y","say ""hi"""\n"line\nbreak",3');
});

// The Go server embeds this file as the system prompt for output_mode "openui".
test('server/openui_prompt.md matches the component library', () => {
    const file = path.resolve(__dirname, '../../server/openui_prompt.md');
    const prompt = buildOpenUIPrompt().trim() + '\n';
    if (process.env.UPDATE_OPENUI_PROMPT) { // eslint-disable-line no-process-env
        fs.writeFileSync(file, prompt);
    }
    expect(fs.readFileSync(file, 'utf8')).toBe(prompt);
});

test('null skips a leading optional argument', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(
        <OpenUIBlock
            isStreaming={false}
            source={'root = Stack([c])\nc = BarChart(null, ["가", "나"], [1, 2], "건")'}
        />,
    ));
    expect(container.textContent).toContain('2건');
    expect(container.textContent).not.toContain('UI 일부를 표시하지 못했습니다');
    await act(async () => root.unmount());
});
