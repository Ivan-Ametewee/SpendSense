import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../app.module.js';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { IdempotencyModule } from '../../infrastructure/idempotency/idempotency.module.js';
import { JournalService } from '../accounting/application/services/journal.service.js';
import { TransactionsModule } from './transactions.module.js';
import { TransactionsService } from './transactions.service.js';

describe('TransactionsModule', () => {
  it('is registered in the application', () => {
    const imports = Reflect.getMetadata('imports', AppModule) as unknown[];
    expect(imports).toContain(TransactionsModule);
  });

  it('gets the accounting services it needs', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        IdempotencyModule,
        TransactionsModule,
      ],
    })
      // Wiring only: no database connection in unit tests.
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    const service = moduleRef.get(TransactionsService);
    expect(service).toBeInstanceOf(TransactionsService);
    expect(service.journal).toBeInstanceOf(JournalService);
  });
});
