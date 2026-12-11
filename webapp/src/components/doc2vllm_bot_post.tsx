import React, {useEffect, useMemo, useRef, useState} from 'react';

import type {WebSocketMessage} from '@mattermost/client';

import PostText from './post_text';

import {splitResponseParts} from '../response_parts';
import {isDoc2VLLMAwaitingFirstChunk} from '../streaming';

type PostUpdateData = {
    post_id?: string;
    next?: string;
    control?: string;
};

type Props = {
    post: any;
    websocketRegister: (postID: string, listenerID: string, listener: (msg: WebSocketMessage<PostUpdateData>) => void) => void;
    websocketUnregister: (postID: string, listenerID: string) => void;
};

const containerStyle: React.CSSProperties = {display: 'flex', flexDirection: 'column', gap: '8px'};
const statusStyle: React.CSSProperties = {color: 'rgba(var(--center-channel-color-rgb), 0.72)', fontSize: '12px', fontWeight: 600, letterSpacing: '0.01em'};
const precontentStyle: React.CSSProperties = {alignItems: 'center', color: 'rgba(var(--center-channel-color-rgb), 0.72)', display: 'inline-flex', fontSize: '13px', gap: '8px'};
const spinnerStyle: React.CSSProperties = {animation: 'doc2vllm-stream-cursor-blink 700ms linear infinite', background: 'rgba(var(--center-channel-color-rgb), 0.16)', borderRadius: '999px', display: 'inline-block', height: '10px', width: '10px'};
const footerStyle: React.CSSProperties = {alignItems: 'center', color: 'rgba(var(--center-channel-color-rgb), 0.56)', display: 'flex', flexWrap: 'wrap', fontSize: '12px', gap: '4px 12px'};
export default function Doc2VLLMBotPost(props: Props) {
    const [message, setMessage] = useState(getRenderableMessage(props.post));
    const [generating, setGenerating] = useState(isStreamingPost(props.post));
    const [precontent, setPrecontent] = useState(isDoc2VLLMAwaitingFirstChunk(props.post));
    const listenerID = useRef(`doc2vllm-${Math.random().toString(36).slice(2)}`);
    const parts = useMemo(() => splitResponseParts(message), [message]);
    const model = props.post?.props?.doc2vllm_model || '';

    useEffect(() => {
        setMessage(getRenderableMessage(props.post));
        setGenerating(isStreamingPost(props.post));
        setPrecontent(isDoc2VLLMAwaitingFirstChunk(props.post));
    }, [props.post.id, props.post.message, props.post.props?.doc2vllm_streaming, props.post.props?.doc2vllm_stream_status, props.post.props?.doc2vllm_stream_placeholder]);

    const listener = useMemo(() => ((msg: WebSocketMessage<PostUpdateData>) => {
        const data = msg?.data || {};
        if (data.post_id !== props.post.id) {
            return;
        }
        if (data.control === 'start') {
            setGenerating(true);
            setPrecontent(true);
            setMessage('');
            return;
        }
        if (typeof data.next === 'string' && data.next !== '') {
            setGenerating(true);
            setPrecontent(false);
            setMessage(data.next);
            return;
        }
        if (data.control === 'end' || data.control === 'cancel') {
            setGenerating(false);
            setPrecontent(false);
        }
    }), [props.post.id]);

    useEffect(() => {
        props.websocketRegister(props.post.id, listenerID.current, listener);
        return () => props.websocketUnregister(props.post.id, listenerID.current);
    }, [listener, props.post.id, props.websocketRegister, props.websocketUnregister]);

    return (
        <div
            data-testid='doc2vllm-bot-post'
            style={containerStyle}
        >
            {precontent && <span style={precontentStyle}><span style={spinnerStyle}/>{'응답을 준비하고 있습니다...'}</span>}
            <PostText
                channelID={props.post.channel_id}
                message={parts.body}
                postID={props.post.id}
                rootID={props.post.root_id || props.post.id}
                showCursor={generating && !precontent}
            />
            {parts.reasoning && props.post?.props?.doc2vllm_show_reasoning === true && (
                <details className='doc2vllm-reasoning'>
                    <summary>{'생각 과정 보기'}</summary>
                    <PostText
                        channelID={props.post.channel_id}
                        message={parts.reasoning}
                        postID={`${props.post.id}-reasoning`}
                    />
                </details>
            )}
            {generating && !precontent && <span style={statusStyle}>{'응답 생성 중...'}</span>}
            {!generating && parts.correlationID && (
                <div
                    data-testid='doc2vllm-post-footer'
                    style={footerStyle}
                >
                    {model && <span>{model}</span>}
                    {parts.duration && <span>{parts.duration}</span>}
                    {parts.correlationID && <span title={'Correlation ID'}>{`ID ${parts.correlationID}`}</span>}
                </div>
            )}
        </div>
    );
}

function isStreamingPost(post: any) {
    return post?.props?.doc2vllm_streaming === 'true' || post?.props?.doc2vllm_stream_status === 'streaming';
}

function getRenderableMessage(post: any) {
    if (isDoc2VLLMAwaitingFirstChunk(post)) {
        return '';
    }
    return post?.message || '';
}
