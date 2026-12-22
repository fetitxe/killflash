import { preview } from 'vite';

export default async function start(config) {
  const url = new URL(config.projects[0].use.baseURL);
  const server = await preview({
    base: url.pathname,
    preview: { host: url.hostname, port: Number(url.port), strictPort: true, open: false },
  });
  return () => server.close();
}
