import { ConsoleLogger, Logger } from '@nestjs/common';
import { SecurityLogService } from './security-log.service.js';

describe('SecurityLogService', () => {
  let lines: string[];

  beforeEach(() => {
    lines = [];
    Logger.overrideLogger(new ConsoleLogger({ json: true }));
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      lines.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('AC-23: writes exactly one JSON line with the fixed fields', () => {
    new SecurityLogService().log({
      event: 'auth.login',
      actorId: 'usr-001',
      targetId: null,
      ip: '127.0.0.1',
      result: 'success',
    });

    expect(lines).toHaveLength(1);
    expect(lines[0].trimEnd().split('\n')).toHaveLength(1);
    const record = JSON.parse(lines[0]) as {
      context: string;
      message: Record<string, unknown>;
    };
    expect(record.context).toBe('Security');
    expect(Object.keys(record.message).sort()).toEqual(
      ['actorId', 'event', 'ip', 'result', 'targetId', 'time'].sort(),
    );
    expect(record.message.time).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
  });

  it('AC-23: keeps a value containing a newline on one line', () => {
    const forged = 'x\n{"level":"log","message":"forged"}';
    new SecurityLogService().log({
      event: 'auth.login',
      actorId: forged,
      targetId: null,
      ip: null,
      result: 'failure',
    });

    expect(lines).toHaveLength(1);
    expect(lines[0].trimEnd().split('\n')).toHaveLength(1);
    const record = JSON.parse(lines[0]) as { message: { actorId: string } };
    expect(record.message.actorId).toBe(forged);
  });
});
