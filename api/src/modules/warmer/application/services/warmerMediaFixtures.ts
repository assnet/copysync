/** Ogg/Opus mínimo de teste: página com `OpusHead` (pre-skip 312) e página final com a posição do áudio. */
export function oggOpus(seconds: number): Buffer {
  const page = (granule: number, payload: Buffer) => {
    const header = Buffer.alloc(28);
    header.write('OggS', 0, 'latin1');
    header.writeBigInt64LE(BigInt(granule), 6);
    header[26] = 1;
    header[27] = payload.length;
    return Buffer.concat([header, payload]);
  };
  const head = Buffer.alloc(19);
  head.write('OpusHead', 0, 'latin1');
  head[8] = 1;
  head[9] = 1;
  head.writeUInt16LE(312, 10);
  return Buffer.concat([page(0, head), page(312 + Math.round(seconds * 48_000), Buffer.alloc(10))]);
}
