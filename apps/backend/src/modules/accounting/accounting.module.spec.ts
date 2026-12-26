import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../app.module.js';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { AccountingModule } from './accounting.module.js';

describe('AccountingModule', () => {
  it('is registered in the application', () => {
    const imports = Reflect.getMetadata('imports', AppModule) as unknown[];
    expect(imports).toContain(AccountingModule);
  });

  it('can be imported by another business module', async () => {
    @Module({ imports: [AccountingModule] })
    class ConsumerModule {}
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        ConsumerModule,
      ],
    }).compile();
    expect(moduleRef.get(AccountingModule)).toBeInstanceOf(AccountingModule);
  });
});
