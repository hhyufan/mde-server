import { Controller, Get, Header, Optional } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

const SERVER_VERSION = process.env.MDE_SERVER_VERSION || '0.2.0';
type DatabaseState = 'connected' | 'connecting' | 'disconnecting' | 'disconnected';

@Controller()
export class HomeController {
  constructor(@Optional() @InjectConnection() private readonly database?: Connection) {}

  @Get('health')
  @Header('Cache-Control', 'no-store')
  getHealth() {
    const database = this.database ? this.getDatabaseState(this.database.readyState) : 'disabled';
    return {
      status: database === 'connected' || database === 'disabled' ? 'operational' : 'degraded',
      services: {
        api: 'operational',
        database,
      },
      version: SERVER_VERSION,
      checkedAt: new Date().toISOString(),
    };
  }

  private getDatabaseState(readyState: number): DatabaseState {
    if (readyState === 1) return 'connected';
    if (readyState === 2) return 'connecting';
    if (readyState === 3) return 'disconnecting';
    return 'disconnected';
  }
}
