import { brand, logo } from "@/lib/brand";
export async function GET() {
  const b = await logo(await brand());
  return b
    ? new Response(new Uint8Array(b), {
        headers: {
          "content-type": "image/png",
          "cache-control": "private, max-age=300",
        },
      })
    : new Response(null, { status: 404 });
}
