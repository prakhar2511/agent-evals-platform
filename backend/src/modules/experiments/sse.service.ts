import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Subject } from 'rxjs';

interface Channel {
  subject: Subject<{ event: string; data: unknown }>;
  heartbeat: NodeJS.Timeout;
  refcount: number;
}

@Injectable()
export class SseService implements OnModuleDestroy {
  private readonly channels = new Map<string, Channel>();

  channel(experimentId: string) {
    let ch = this.channels.get(experimentId);
    if (!ch) {
      ch = {
        subject: new Subject(),
        heartbeat: setInterval(() => ch!.subject.next({ event: 'keepalive', data: {} }), 15_000),
        refcount: 0,
      };
      this.channels.set(experimentId, ch);
    }
    ch.refcount++;
    return ch.subject.asObservable();
  }

  release(experimentId: string) {
    const ch = this.channels.get(experimentId);
    if (!ch) return;
    ch.refcount--;
    if (ch.refcount <= 0) this.destroy(experimentId);
  }

  emit(experimentId: string, event: string, data: unknown) {
    this.channels.get(experimentId)?.subject.next({ event, data });
  }

  close(experimentId: string) {
    const ch = this.channels.get(experimentId);
    if (ch) { ch.subject.complete(); this.destroy(experimentId); }
  }

  private destroy(experimentId: string) {
    const ch = this.channels.get(experimentId);
    if (!ch) return;
    clearInterval(ch.heartbeat);
    this.channels.delete(experimentId);
  }

  onModuleDestroy() {
    for (const id of [...this.channels.keys()]) this.destroy(id);
  }
}