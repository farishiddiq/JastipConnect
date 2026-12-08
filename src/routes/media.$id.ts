import { createFileRoute } from '@tanstack/react-router';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute('/media/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!UUID.test(params.id)) return new Response('Not found', { status: 404 });
        const { getDb } = await import('@/backend/db/client');
        const { getSessionUser } = await import('@/backend/auth/session');
        const { readMedia } = await import('@/backend/media');
        const m = await readMedia(getDb(), params.id, await getSessionUser());
        if (!m) return new Response('Not found', { status: 404 });
        const isPublic = ['trip', 'item', 'item_video'].includes(m.kind);
        return new Response(new Uint8Array(m.data), {
          headers: {
            'content-type': m.mime,
            'x-content-type-options': 'nosniff',
            'content-disposition': 'inline',
            'cache-control': isPublic ? 'public, max-age=86400, immutable' : 'private, no-store',
          },
        });
      },
    },
  },
});
