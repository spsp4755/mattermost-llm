import React, {createContext, useContext, useMemo, useState} from 'react';
import {createLibrary, defineComponent, useIsStreaming} from '@openuidev/react-lang';
import {z} from 'zod/v4';

// Components the model may use inside an ```openui-lang block.
// After changing anything here run `UPDATE_OPENUI_PROMPT=1 npx jest openui` to regenerate server/openui_prompt.md.

export type OpenUIPostContextValue = {
    channelID?: string;
    rootID?: string;
    sendReply?: (channelID: string, rootID: string, message: string) => Promise<unknown>;
};

export const OpenUIPostContext = createContext<OpenUIPostContextValue>({});

const fg = 'rgb(var(--center-channel-color-rgb))';
const muted = 'rgba(var(--center-channel-color-rgb), 0.64)';
const subtle = 'rgba(var(--center-channel-color-rgb), 0.06)';
const border = '1px solid rgba(var(--center-channel-color-rgb), 0.16)';
const accent = 'var(--button-bg)';
const palette = ['var(--button-bg)', '#3db887', '#ffbc1f', '#d24b4e', '#8d5ee6', '#1fa7c5', '#e07b39', '#7a869a'];
const tones: Record<string, {bg: string; fg: string}> = {
    info: {bg: 'rgba(var(--button-bg-rgb), 0.08)', fg: 'var(--button-bg)'},
    success: {bg: 'rgba(61, 184, 135, 0.12)', fg: '#06814f'},
    warning: {bg: 'rgba(255, 188, 31, 0.16)', fg: '#a06a00'},
    error: {bg: 'rgba(var(--error-text-color-rgb), 0.1)', fg: 'var(--error-text)'},
    neutral: {bg: subtle, fg: muted},
};

const cardStyle: React.CSSProperties = {border, borderRadius: '8px', margin: '8px 0', padding: '10px 12px'};
const titleStyle: React.CSSProperties = {color: fg, fontWeight: 600, marginBottom: '8px'};
const buttonStyle: React.CSSProperties = {background: 'transparent', border, borderRadius: '6px', color: fg, cursor: 'pointer', fontSize: '12px', fontWeight: 600, padding: '4px 10px'};

function formatNumber(value: number) {
    return Number.isFinite(value) ? value.toLocaleString() : String(value);
}

function CopyButton({value, label}: {value: string; label: string}) {
    const [copied, setCopied] = useState(false);
    return (
        <button
            style={buttonStyle}
            type='button'
            onClick={async () => {
                await navigator.clipboard?.writeText(value).catch(() => undefined);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
            }}
        >{copied ? '복사됨' : label}</button>
    );
}

// ---------- Text and layout ----------

const Heading = defineComponent({
    name: 'Heading',
    description: 'A short section heading.',
    props: z.object({
        text: z.string().describe('Heading text'),
    }),
    component: ({props}) => <div style={{color: fg, fontSize: '15px', fontWeight: 700, margin: '10px 0 4px'}}>{props.text}</div>,
});

const Text = defineComponent({
    name: 'Text',
    description: 'A paragraph of plain text (no Markdown).',
    props: z.object({
        content: z.string().describe('Plain text'),
    }),
    component: ({props}) => <p style={{color: fg, margin: '4px 0', whiteSpace: 'pre-wrap'}}>{props.content}</p>,
});

const List = defineComponent({
    name: 'List',
    description: 'A bulleted or numbered list of short items.',
    props: z.object({
        items: z.array(z.string()).describe('List items'),
        ordered: z.boolean().optional().describe('true for a numbered list'),
    }),
    component: ({props}) => {
        const Tag = props.ordered ? 'ol' : 'ul';
        return <Tag style={{color: fg, margin: '4px 0', paddingLeft: '20px'}}>{props.items.map((item, index) => <li key={index}>{item}</li>)}</Tag>;
    },
});

const Callout = defineComponent({
    name: 'Callout',
    description: 'A highlighted notice box for a key point, tip, warning or error.',
    props: z.object({
        tone: z.enum(['info', 'success', 'warning', 'error']).describe('Visual tone'),
        title: z.string().describe('Short headline'),
        content: z.string().optional().describe('Optional detail text'),
    }),
    component: ({props}) => {
        const tone = tones[props.tone] || tones.info;
        return (
            <div style={{background: tone.bg, borderLeft: `4px solid ${tone.fg}`, borderRadius: '6px', margin: '8px 0', padding: '8px 12px'}}>
                <div style={{color: tone.fg, fontWeight: 700}}>{props.title}</div>
                {props.content && <div style={{color: fg, marginTop: '2px', whiteSpace: 'pre-wrap'}}>{props.content}</div>}
            </div>
        );
    },
});

const Tags = defineComponent({
    name: 'Tags',
    description: 'A row of small labels such as categories, statuses or keywords.',
    props: z.object({
        items: z.array(z.string()).describe('Label texts'),
        tone: z.enum(['info', 'success', 'warning', 'error', 'neutral']).optional().describe('Color for all labels'),
    }),
    component: ({props}) => {
        const tone = tones[props.tone || 'neutral'] || tones.neutral;
        return (
            <div style={{display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '6px 0'}}>
                {props.items.map((item, index) => (
                    <span
                        key={index}
                        style={{background: tone.bg, borderRadius: '999px', color: tone.fg, fontSize: '12px', fontWeight: 600, padding: '2px 10px'}}
                    >{item}</span>
                ))}
            </div>
        );
    },
});

const KeyValue = defineComponent({
    name: 'KeyValue',
    description: 'Label/value pairs, e.g. properties of one item. labels and values must have the same length.',
    props: z.object({
        labels: z.array(z.string()).describe('Field names'),
        values: z.array(z.string()).describe('One value per label'),
    }),
    component: ({props}) => (
        <dl style={{display: 'grid', gap: '4px 16px', gridTemplateColumns: 'max-content 1fr', margin: '6px 0'}}>
            {props.labels.map((label, index) => (
                <React.Fragment key={index}>
                    <dt style={{color: muted}}>{label}</dt>
                    <dd style={{color: fg, margin: 0}}>{props.values[index] ?? ''}</dd>
                </React.Fragment>
            ))}
        </dl>
    ),
});

const Code = defineComponent({
    name: 'Code',
    description: 'A code or command snippet with a copy button.',
    props: z.object({
        code: z.string().describe('The code text'),
        language: z.string().optional().describe('Language name, e.g. "bash"'),
    }),
    component: ({props}) => (
        <div style={{margin: '8px 0'}}>
            <div style={{alignItems: 'center', display: 'flex', justifyContent: 'space-between', marginBottom: '4px'}}>
                <span style={{color: muted, fontSize: '12px'}}>{props.language || 'code'}</span>
                <CopyButton
                    label='복사'
                    value={props.code}
                />
            </div>
            <pre className='post-code'><code>{props.code}</code></pre>
        </div>
    ),
});

// ---------- Data ----------

const Metric = defineComponent({
    name: 'Metric',
    description: 'A single KPI tile. Consecutive Metrics are laid out side by side.',
    props: z.object({
        label: z.string().describe('What is measured'),
        value: z.string().describe('Formatted value, e.g. "1,234" or "12.5%"'),
        change: z.string().optional().describe('Optional change, e.g. "+4.2%" or "-3"'),
    }),
    component: ({props}) => {
        const negative = (props.change || '').trim().startsWith('-');
        return (
            <div style={{border, borderRadius: '8px', display: 'inline-flex', flexDirection: 'column', gap: '2px', margin: '4px 8px 4px 0', minWidth: '120px', padding: '8px 12px', verticalAlign: 'top'}}>
                <span style={{color: muted, fontSize: '12px'}}>{props.label}</span>
                <span style={{color: fg, fontSize: '20px', fontWeight: 600}}>{props.value}</span>
                {props.change && <span style={{color: negative ? 'var(--error-text)' : 'var(--online-indicator)', fontSize: '12px', fontWeight: 600}}>{props.change}</span>}
            </div>
        );
    },
});

const Progress = defineComponent({
    name: 'Progress',
    description: 'A progress bar for completion or usage, e.g. 72 of 100.',
    props: z.object({
        label: z.string().describe('What is progressing'),
        value: z.number().describe('Current amount'),
        max: z.number().optional().describe('Total amount, default 100'),
    }),
    component: ({props}) => {
        const max = props.max && props.max > 0 ? props.max : 100;
        const ratio = Math.max(0, Math.min(1, props.value / max));
        return (
            <div style={{margin: '6px 0', maxWidth: '560px'}}>
                <div style={{color: fg, display: 'flex', fontSize: '12px', justifyContent: 'space-between', marginBottom: '4px'}}>
                    <span>{props.label}</span>
                    <span style={{color: muted}}>{`${formatNumber(props.value)} / ${formatNumber(max)} (${Math.round(ratio * 100)}%)`}</span>
                </div>
                <div style={{background: subtle, borderRadius: '999px', height: '8px', overflow: 'hidden'}}>
                    <div style={{background: accent, height: '100%', width: `${ratio * 100}%`}}/>
                </div>
            </div>
        );
    },
});

type Cell = string | number;

export function toCSV(columns: string[], rows: Cell[][]) {
    const escape = (cell: Cell) => {
        const text = String(cell ?? '');
        return (/[",\n]/).test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [columns, ...rows].map((row) => row.map(escape).join(',')).join('\n');
}

function TableView({columns, rows}: {columns: string[]; rows: Cell[][]}) {
    const [sort, setSort] = useState<{index: number; desc: boolean} | null>(null);
    const sortedRows = useMemo(() => {
        if (!sort) {
            return rows;
        }
        const direction = sort.desc ? -1 : 1;
        return [...rows].sort((a, b) => {
            const left = a[sort.index];
            const right = b[sort.index];
            if (typeof left === 'number' && typeof right === 'number') {
                return (left - right) * direction;
            }
            return String(left ?? '').localeCompare(String(right ?? ''), undefined, {numeric: true}) * direction;
        });
    }, [rows, sort]);

    return (
        <div style={{margin: '8px 0', maxWidth: '100%'}}>
            <div style={{overflowX: 'auto'}}>
                <table style={{borderCollapse: 'collapse', color: fg}}>
                    <thead>
                        <tr>
                            {columns.map((column, index) => (
                                <th
                                    aria-sort={sort?.index === index ? (sort.desc ? 'descending' : 'ascending') : 'none'}
                                    key={index}
                                    style={{background: subtle, border, cursor: 'pointer', padding: '6px 10px', textAlign: 'left', userSelect: 'none', whiteSpace: 'nowrap'}}
                                    title='클릭해서 정렬'
                                    onClick={() => setSort((current) => (current?.index === index ? {index, desc: !current.desc} : {index, desc: false}))}
                                >{column}{sort?.index === index ? (sort.desc ? ' ▼' : ' ▲') : ''}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {sortedRows.map((row, rowIndex) => (
                            <tr key={rowIndex}>
                                {row.map((cell, cellIndex) => (
                                    <td
                                        key={cellIndex}
                                        style={{border, padding: '6px 10px', textAlign: typeof cell === 'number' ? 'right' : 'left'}}
                                    >{typeof cell === 'number' ? formatNumber(cell) : cell}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div style={{marginTop: '4px'}}>
                <CopyButton
                    label='CSV 복사'
                    value={toCSV(columns, rows)}
                />
            </div>
        </div>
    );
}

const Table = defineComponent({
    name: 'Table',
    description: 'A data table. Every row must have one cell per column. Users can sort columns and copy it as CSV.',
    props: z.object({
        columns: z.array(z.string()).describe('Column headers'),
        rows: z.array(z.array(z.union([z.string(), z.number()]))).describe('Rows of cells; use numbers for numeric cells'),
    }),
    component: ({props}) => (
        <TableView
            columns={props.columns}
            rows={props.rows}
        />
    ),
});

// ---------- Charts (plain SVG/CSS, no chart library) ----------

function ChartFrame({title, children}: {title?: string; children: React.ReactNode}) {
    return (
        <div style={{...cardStyle, maxWidth: '560px'}}>
            {title && <div style={titleStyle}>{title}</div>}
            {children}
        </div>
    );
}

function Swatch({index}: {index: number}) {
    return <span style={{background: palette[index % palette.length], borderRadius: '2px', display: 'inline-block', flex: '0 0 auto', height: '10px', width: '10px'}}/>;
}

const BarChart = defineComponent({
    name: 'BarChart',
    description: 'Horizontal bar chart comparing categories. labels and values must have the same length. Use only real numbers from the conversation.',
    props: z.object({
        title: z.string().optional().describe('Chart title'),
        labels: z.array(z.string()).describe('Category names'),
        values: z.array(z.number()).describe('One number per label'),
        unit: z.string().optional().describe('Unit shown after each value, e.g. "%" or "건"'),
    }),
    component: ({props}) => {
        const max = Math.max(0, ...props.values.map((value) => Math.abs(value))) || 1;
        return (
            <ChartFrame title={props.title}>
                {props.labels.map((label, index) => {
                    const value = props.values[index] ?? 0;
                    return (
                        <div
                            key={index}
                            style={{alignItems: 'center', display: 'grid', gap: '8px', gridTemplateColumns: 'minmax(60px, 30%) 1fr auto', margin: '4px 0'}}
                        >
                            <span style={{color: muted, fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{label}</span>
                            <span style={{background: subtle, borderRadius: '4px', height: '12px'}}>
                                <span style={{background: value < 0 ? 'var(--error-text)' : accent, borderRadius: '4px', display: 'block', height: '100%', width: `${(Math.abs(value) / max) * 100}%`}}/>
                            </span>
                            <span style={{color: fg, fontSize: '12px', fontVariantNumeric: 'tabular-nums'}}>{`${formatNumber(value)}${props.unit || ''}`}</span>
                        </div>
                    );
                })}
            </ChartFrame>
        );
    },
});

type ElementLike<P> = {props?: Partial<P>} | null | undefined;

const Series = defineComponent({
    name: 'Series',
    description: 'One named line for LineChart. values must have one number per LineChart label.',
    props: z.object({
        name: z.string().describe('Series name shown in the legend'),
        values: z.array(z.number()).describe('One number per x-axis label'),
    }),
    component: () => null,
});

const LineChart = defineComponent({
    name: 'LineChart',
    description: 'Line chart for trends over time or ordered steps, with one or more Series.',
    props: z.object({
        title: z.string().optional().describe('Chart title'),
        labels: z.array(z.string()).describe('X-axis labels in order, e.g. months'),
        series: z.array(Series.ref).describe('Lines to draw'),
        unit: z.string().optional().describe('Unit for values'),
    }),
    component: ({props}) => {
        const series = (props.series as Array<ElementLike<{name: string; values: number[]}>>).map((item) => ({name: item?.props?.name || '', values: (item?.props?.values || []).slice(0, props.labels.length)}));
        const all = series.flatMap((item) => item.values).filter((value) => Number.isFinite(value));
        const width = 520;
        const height = 200;
        const pad = {left: 48, right: 12, top: 10, bottom: 28};
        const min = Math.min(0, ...all);
        const max = Math.max(...all, min + 1);
        const count = Math.max(props.labels.length, 2);
        const x = (index: number) => pad.left + (((width - pad.left - pad.right) * index) / (count - 1));
        const y = (value: number) => pad.top + ((height - pad.top - pad.bottom) * (1 - ((value - min) / (max - min))));
        const labelEvery = Math.ceil(props.labels.length / 8) || 1;
        return (
            <ChartFrame title={props.title}>
                <svg
                    aria-label={props.title || 'line chart'}
                    role='img'
                    style={{display: 'block', maxWidth: '100%'}}
                    viewBox={`0 0 ${width} ${height}`}
                >
                    {[min, (min + max) / 2, max].map((tick, index) => (
                        <g key={index}>
                            <line
                                stroke='rgba(var(--center-channel-color-rgb), 0.12)'
                                x1={pad.left}
                                x2={width - pad.right}
                                y1={y(tick)}
                                y2={y(tick)}
                            />
                            <text
                                fill={muted}
                                fontSize='10'
                                textAnchor='end'
                                x={pad.left - 6}
                                y={y(tick) + 3}
                            >{`${formatNumber(Math.round(tick * 100) / 100)}${props.unit || ''}`}</text>
                        </g>
                    ))}
                    {props.labels.map((label, index) => (index % labelEvery === 0 ? (
                        <text
                            fill={muted}
                            fontSize='10'
                            key={index}
                            textAnchor='middle'
                            x={x(index)}
                            y={height - 8}
                        >{label}</text>
                    ) : null))}
                    {series.map((item, seriesIndex) => {
                        const color = palette[seriesIndex % palette.length];
                        return (
                            <g key={seriesIndex}>
                                <polyline
                                    fill='none'
                                    points={item.values.map((value, index) => `${x(index)},${y(value)}`).join(' ')}
                                    stroke={color}
                                    strokeWidth='2'
                                />
                                {item.values.map((value, index) => (
                                    <circle
                                        cx={x(index)}
                                        cy={y(value)}
                                        fill={color}
                                        key={index}
                                        r='3'
                                    >
                                        <title>{`${item.name ? `${item.name} · ` : ''}${props.labels[index]}: ${formatNumber(value)}${props.unit || ''}`}</title>
                                    </circle>
                                ))}
                            </g>
                        );
                    })}
                </svg>
                {series.length > 1 && (
                    <div style={{display: 'flex', flexWrap: 'wrap', gap: '4px 12px', marginTop: '6px'}}>
                        {series.map((item, index) => (
                            <span
                                key={index}
                                style={{alignItems: 'center', color: muted, display: 'inline-flex', fontSize: '12px', gap: '4px'}}
                            ><Swatch index={index}/>{item.name}</span>
                        ))}
                    </div>
                )}
            </ChartFrame>
        );
    },
});

const PieChart = defineComponent({
    name: 'PieChart',
    description: 'Donut chart for shares of a whole (at most 8 slices). labels and values must have the same length.',
    props: z.object({
        title: z.string().optional().describe('Chart title'),
        labels: z.array(z.string()).describe('Slice names'),
        values: z.array(z.number()).describe('One non-negative number per label'),
    }),
    component: ({props}) => {
        const values = props.labels.map((_, index) => Math.max(0, props.values[index] || 0));
        const total = values.reduce((sum, value) => sum + value, 0) || 1;
        const radius = 15.9155; // circumference of 100 makes dash lengths percentages
        let offset = 25;
        return (
            <ChartFrame title={props.title}>
                <div style={{alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '16px'}}>
                    <svg
                        aria-label={props.title || 'pie chart'}
                        role='img'
                        style={{height: '120px', width: '120px'}}
                        viewBox='0 0 42 42'
                    >
                        <circle
                            cx='21'
                            cy='21'
                            fill='none'
                            r={radius}
                            stroke={subtle}
                            strokeWidth='6'
                        />
                        {values.map((value, index) => {
                            const share = (value / total) * 100;
                            const dashOffset = offset;
                            offset -= share;
                            return (
                                <circle
                                    cx='21'
                                    cy='21'
                                    fill='none'
                                    key={index}
                                    r={radius}
                                    stroke={palette[index % palette.length]}
                                    strokeDasharray={`${share} ${100 - share}`}
                                    strokeDashoffset={dashOffset}
                                    strokeWidth='6'
                                >
                                    <title>{`${props.labels[index]}: ${formatNumber(value)} (${Math.round(share)}%)`}</title>
                                </circle>
                            );
                        })}
                    </svg>
                    <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                        {props.labels.map((label, index) => (
                            <span
                                key={index}
                                style={{alignItems: 'center', color: fg, display: 'inline-flex', fontSize: '12px', gap: '6px'}}
                            ><Swatch index={index}/>{`${label} · ${formatNumber(values[index])} (${Math.round((values[index] / total) * 100)}%)`}</span>
                        ))}
                    </div>
                </div>
            </ChartFrame>
        );
    },
});

const Step = defineComponent({
    name: 'Step',
    description: 'One entry of a Timeline.',
    props: z.object({
        title: z.string().describe('Step title'),
        detail: z.string().optional().describe('Optional description'),
        status: z.enum(['done', 'current', 'todo']).optional().describe('Progress state'),
        date: z.string().optional().describe('Optional date or time label'),
    }),
    component: () => null,
});

const Timeline = defineComponent({
    name: 'Timeline',
    description: 'Ordered steps of a process, plan or history.',
    props: z.object({
        title: z.string().optional().describe('Timeline title'),
        steps: z.array(Step.ref).describe('Steps in order'),
    }),
    component: ({props}) => {
        const steps = (props.steps as Array<ElementLike<{title: string; detail: string; status: string; date: string}>>).map((step) => step?.props || {});
        return (
            <ChartFrame title={props.title}>
                <ol style={{listStyle: 'none', margin: 0, padding: 0}}>
                    {steps.map((step, index) => {
                        let color = 'rgba(var(--center-channel-color-rgb), 0.32)';
                        if (step.status === 'done') {
                            color = '#3db887';
                        } else if (step.status === 'current') {
                            color = accent;
                        }
                        return (
                            <li
                                key={index}
                                style={{display: 'grid', gap: '10px', gridTemplateColumns: '14px 1fr', paddingBottom: index === steps.length - 1 ? 0 : '10px'}}
                            >
                                <span style={{background: step.status === 'todo' ? 'transparent' : color, border: `2px solid ${color}`, borderRadius: '50%', height: '12px', marginTop: '3px', width: '12px'}}/>
                                <span>
                                    <span style={{color: fg, fontWeight: 600}}>{step.title}</span>
                                    {step.date && <span style={{color: muted, fontSize: '12px', marginLeft: '8px'}}>{step.date}</span>}
                                    {step.detail && <div style={{color: muted, fontSize: '13px'}}>{step.detail}</div>}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            </ChartFrame>
        );
    },
});

// ---------- Interaction ----------

function SuggestedRepliesView({options}: {options: string[]}) {
    const {channelID, rootID, sendReply} = useContext(OpenUIPostContext);
    const streaming = useIsStreaming();
    const [sent, setSent] = useState('');
    const [error, setError] = useState('');
    const disabled = streaming || !channelID || !rootID || !sendReply || sent !== '';
    return (
        <div style={{alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '8px 0'}}>
            {options.map((option, index) => (
                <button
                    disabled={disabled}
                    key={index}
                    style={{...buttonStyle, borderRadius: '999px', color: sent === option ? accent : fg, cursor: disabled ? 'default' : 'pointer', opacity: disabled && sent !== option ? 0.6 : 1}}
                    type='button'
                    onClick={async () => {
                        if (disabled || !sendReply || !channelID || !rootID) {
                            return;
                        }
                        setSent(option);
                        setError('');
                        try {
                            await sendReply(channelID, rootID, option);
                        } catch (err) {
                            setSent('');
                            setError(err instanceof Error ? err.message : '전송하지 못했습니다.');
                        }
                    }}
                >{option}</button>
            ))}
            {error && <span style={{color: 'var(--error-text)', fontSize: '12px'}}>{error}</span>}
        </div>
    );
}

const SuggestedReplies = defineComponent({
    name: 'SuggestedReplies',
    description: 'Buttons with follow-up questions the user is likely to ask next. Clicking one posts it as the user\'s reply in this thread. Use at most once, at the end, with 2-4 short options.',
    props: z.object({
        options: z.array(z.string()).describe('Follow-up questions written as the user would type them'),
    }),
    component: ({props}) => <SuggestedRepliesView options={props.options}/>,
});

// ---------- Containers ----------

// ponytail: two nesting levels (containers hold leaves) instead of recursive schemas; enough for chat answers.
type Ref = z.ZodType;
const refOf = (component: {ref: unknown}) => component.ref as Ref;
const leafRefs = [Heading, Text, List, Callout, Tags, KeyValue, Code, Metric, Progress, Table, BarChart, LineChart, PieChart, Timeline].map(refOf);
const unionOf = (refs: Ref[]) => z.union(refs as [Ref, Ref, ...Ref[]]);
const leaf = unionOf(leafRefs);

const Card = defineComponent({
    name: 'Card',
    description: 'A bordered section with an optional title that groups other components.',
    props: z.object({
        title: z.string().optional().describe('Section title'),
        children: z.array(leaf).describe('Components inside the card'),
    }),
    component: ({props, renderNode}) => (
        <div style={cardStyle}>
            {props.title && <div style={titleStyle}>{props.title}</div>}
            {renderNode(props.children)}
        </div>
    ),
});

const Columns = defineComponent({
    name: 'Columns',
    description: 'Places 2-3 components side by side (they wrap on narrow screens). Good for comparing options.',
    props: z.object({
        children: z.array(unionOf([refOf(Card), ...leafRefs])).describe('Components, one per column'),
    }),
    component: ({props, renderNode}) => (
        <div style={{display: 'grid', gap: '12px', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))'}}>
            {(props.children as unknown[]).map((child, index) => <div key={index}>{renderNode(child)}</div>)}
        </div>
    ),
});

const Tab = defineComponent({
    name: 'Tab',
    description: 'One tab of Tabs, or one collapsible section of Accordion.',
    props: z.object({
        label: z.string().describe('Tab or section label'),
        children: z.array(leaf).describe('Content of this tab'),
    }),
    component: ({props, renderNode}) => <div>{renderNode(props.children)}</div>,
});

type TabNode = ElementLike<{label: string; children: unknown}>;

function TabsView({tabs, renderNode}: {tabs: TabNode[]; renderNode: (value: unknown) => React.ReactNode}) {
    const [active, setActive] = useState(0);
    const current = Math.min(active, Math.max(tabs.length - 1, 0));
    return (
        <div style={cardStyle}>
            <div
                role='tablist'
                style={{borderBottom: border, display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '8px'}}
            >
                {tabs.map((tab, index) => (
                    <button
                        aria-selected={index === current}
                        key={index}
                        role='tab'
                        style={{background: 'transparent', border: 'none', borderBottom: index === current ? `2px solid ${accent}` : '2px solid transparent', color: index === current ? accent : muted, cursor: 'pointer', fontWeight: 600, padding: '4px 8px'}}
                        type='button'
                        onClick={() => setActive(index)}
                    >{tab?.props?.label || String(index + 1)}</button>
                ))}
            </div>
            <div role='tabpanel'>{tabs[current] ? renderNode(tabs[current]?.props?.children) : null}</div>
        </div>
    );
}

const Tabs = defineComponent({
    name: 'Tabs',
    description: 'Switchable tabs; only one Tab is visible at a time. Good for alternatives or per-category detail.',
    props: z.object({
        tabs: z.array(Tab.ref).describe('Tabs in order'),
    }),
    component: ({props, renderNode}) => (
        <TabsView
            renderNode={renderNode}
            tabs={props.tabs as TabNode[]}
        />
    ),
});

const Accordion = defineComponent({
    name: 'Accordion',
    description: 'Collapsible sections (each a Tab). Good for FAQs or long optional detail.',
    props: z.object({
        sections: z.array(Tab.ref).describe('Sections in order'),
    }),
    component: ({props, renderNode}) => (
        <div style={{margin: '8px 0'}}>
            {(props.sections as TabNode[]).map((section, index) => (
                <details
                    key={index}
                    style={{border, borderRadius: '6px', marginBottom: '6px', padding: '6px 10px'}}
                >
                    <summary style={{color: fg, cursor: 'pointer', fontWeight: 600}}>{section?.props?.label || String(index + 1)}</summary>
                    <div style={{marginTop: '6px'}}>{renderNode(section?.props?.children)}</div>
                </details>
            ))}
        </div>
    ),
});

const Stack = defineComponent({
    name: 'Stack',
    description: 'Root container. Renders its children top to bottom.',
    props: z.object({
        children: z.array(unionOf([Card, Columns, Tabs, Accordion, SuggestedReplies].map(refOf).concat(leafRefs))).describe('Components in display order'),
    }),
    component: ({props, renderNode}) => <div>{renderNode(props.children)}</div>,
});

export const openUILibrary = createLibrary({
    components: [
        Stack, Card, Columns, Tabs, Accordion, Tab,
        Heading, Text, List, Callout, Tags, KeyValue, Code,
        Metric, Progress, Table, BarChart, LineChart, Series, PieChart, Timeline, Step,
        SuggestedReplies,
    ],
    root: 'Stack',
});

export function buildOpenUIPrompt() {
    return openUILibrary.prompt({
        preamble: [
            'You can optionally include ONE interactive UI block in your Markdown answer, written in openui-lang.',
            'Answer in normal Mattermost Markdown by default. Add an openui-lang block ONLY when the answer contains structured content that is clearer as UI: tables, KPIs, charts, comparisons, timelines, step-by-step plans or option tabs.',
            'For greetings, explanations, short factual answers and small talk, do NOT add any openui-lang block.',
            'Wrap the block in a fenced code block that starts with ```openui-lang and ends with ```. Text before and after the block is shown as normal chat.',
        ].join('\n'),
        additionalRules: [
            'The "first line" and syntax rules apply INSIDE the openui-lang block only. The answer itself may start with normal Markdown text.',
            'Never invent numbers: use only values given by the user, the attachment or the conversation.',
            'To skip an optional argument that comes before other arguments, write null in its place, e.g. BarChart(null, ["A", "B"], [1, 2]).',
            'Pick the simplest component: Table for exact values, BarChart to compare categories, LineChart for trends over time, PieChart for shares of a whole, Timeline for ordered steps, Tabs or Columns to compare options.',
            'Keep the block small: at most 4 top-level components, at most 20 table rows and at most 8 chart categories.',
            'You may end the block with SuggestedReplies offering 2-4 natural follow-up questions.',
            'Write labels in the user\'s language.',
            'Briefly summarize the key takeaway in plain text outside the block.',
        ],
        examples: [
            'root = Stack([k1, k2, chart])\nk1 = Metric("1분기 매출", "3,650만원", "+8%")\nk2 = Metric("고객 수", "412", "+23")\nchart = LineChart("월별 매출", ["1월", "2월", "3월"], [s1], "만원")\ns1 = Series("매출", [1200, 1100, 1350])',
            'root = Stack([cols, next])\ncols = Columns([a, b])\na = Card("A안", [ka])\nka = KeyValue(["비용", "기간"], ["100만원", "2주"])\nb = Card("B안", [kb])\nkb = KeyValue(["비용", "기간"], ["140만원", "1주"])\nnext = SuggestedReplies(["A안의 위험 요소는?", "일정을 표로 정리해줘"])',
            'root = Stack([plan])\nplan = Timeline("도입 일정", [st1, st2, st3])\nst1 = Step("요구사항 정리", "현업 인터뷰", "done", "3월")\nst2 = Step("파일럿", null, "current", "4월")\nst3 = Step("전사 적용", null, "todo", "6월")',
        ],
    });
}
