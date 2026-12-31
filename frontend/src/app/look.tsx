import NotFound from './+not-found';

// Every piece of the look on one page, while developing only: the published app says it doesn't know this address, and doesn't carry the page.
export default __DEV__ ? (require('@/look/Preview') as typeof import('@/look/Preview')).default : NotFound;
