import { createOpenAPI } from 'fumadocs-openapi/server';
import { parse } from 'yaml';
import contract from '../../../api/openapi.yaml?raw';

export const openapi = createOpenAPI({ input: { '../api/openapi.yaml': () => parse(contract) } });
