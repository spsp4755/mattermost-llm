import React from 'react';
import {useSyncExternalStore} from 'use-sync-external-store/shim';

export * from 'react';
export default React;
export {useSyncExternalStore};

let nextId = 0;

function useClientId() {
    const [id] = React.useState(() => `mattermost-llm-openui-${++nextId}`);
    return id;
}

export const useId = React.useId || useClientId;
export const useInsertionEffect = React.useInsertionEffect || React.useLayoutEffect;
