// The caller serializes writers. Persist draft and line before sending or moving the schedule.
export async function issueOnce<T>(ops: {
  find: () => Promise<T | undefined>;
  create: () => Promise<T>;
  complete: (r: T) => Promise<void>;
  advance: () => Promise<void>;
}) {
  const invoice = (await ops.find()) ?? (await ops.create());
  await ops.complete(invoice);
  await ops.advance();
  return invoice;
}
