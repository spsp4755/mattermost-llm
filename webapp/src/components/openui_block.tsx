import React, {useMemo, useState} from 'react';
import {Renderer} from '@openuidev/react-lang';

import {sendThreadReply} from '../client';
import {OpenUIPostContext, openUILibrary} from '../openui/library';

import PluginErrorBoundary from './error_boundary';

type Props = {
    source: string;
    isStreaming: boolean;
    channelID?: string;
    rootID?: string;
};

export default function OpenUIBlock({source, isStreaming, channelID, rootID}: Props) {
    const [errorCount, setErrorCount] = useState(0);
    const context = useMemo(() => ({channelID, rootID, sendReply: sendThreadReply}), [channelID, rootID]);

    return (
        <PluginErrorBoundary area='OpenUI'>
            <OpenUIPostContext.Provider value={context}>
                <div
                    className='doc2vllm-openui'
                    data-testid='doc2vllm-openui'
                >
                    <Renderer
                        response={source}
                        library={openUILibrary}
                        isStreaming={isStreaming}
                        onError={(errors) => setErrorCount(errors.length)}
                    />
                    {/* Small models sometimes emit invalid openui-lang: keep the source reachable instead of losing the answer. */}
                    {!isStreaming && errorCount > 0 && (
                        <details>
                            <summary style={{color: 'rgba(var(--center-channel-color-rgb), 0.56)', cursor: 'pointer', fontSize: '12px'}}>{'UI 일부를 표시하지 못했습니다. 원본 보기'}</summary>
                            <pre className='post-code'><code>{source}</code></pre>
                        </details>
                    )}
                </div>
            </OpenUIPostContext.Provider>
        </PluginErrorBoundary>
    );
}
