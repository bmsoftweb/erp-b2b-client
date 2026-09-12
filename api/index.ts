import { createApp } from '../server/app';

// A Vercel aceita um app Express como handler: ele ja e uma funcao (req, res).
// O vercel.json roteia todo /api/* para ca, preservando o caminho original.
export default createApp();
