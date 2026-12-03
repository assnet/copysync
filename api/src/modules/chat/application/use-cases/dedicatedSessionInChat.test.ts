import { describe, it, expect, vi } from 'vitest';
import { StartConversationUseCase } from './StartConversationUseCase';
import { SuggestContactsUseCase } from './SuggestContactsUseCase';
import { NotFoundError } from '../../../../shared/errors/internal/ResourceErrors';
import { makeSession, makeSessionRepo } from '../../../sessions/application/use-cases/sessionTestFakes';
import { SessionIngestionMode } from '../../../sessions/domain/enums/SessionIngestionMode';

const dedicated = () => makeSession({ ingestionMode: SessionIngestionMode.WARMER });
const PHONE = '5511988887777';

describe('sessão só de aquecimento no chat', () => {
  it('não abre conversa nem cria contato', async () => {
    const contacts = { findOrCreate: vi.fn() };
    const conversations = { create: vi.fn() };
    const useCase = new StartConversationUseCase(conversations as never, contacts as never, makeSessionRepo(dedicated()));
    await expect(useCase.execute({ tenantId: 't1', sessionId: 's1', phone: PHONE })).rejects.toBeInstanceOf(NotFoundError);
    expect(contacts.findOrCreate).not.toHaveBeenCalled();
    expect(conversations.create).not.toHaveBeenCalled();
  });

  it.each([
    ['só de aquecimento', dedicated(), 0, 0],
    ['de outro tenant ou excluída', null, 0, 0],
    ['completa', makeSession(), 1, 1],
  ])('sugestão de contato com sessão %s', async (_n, session, checks, total) => {
    const engine = { checkNumberExists: vi.fn(async () => true), fetchProfilePicture: vi.fn(async () => null) };
    const useCase = new SuggestContactsUseCase({ search: vi.fn(async () => []) } as never, makeSessionRepo(session), engine as never);
    expect(await useCase.execute({ tenantId: 't1', term: PHONE, sessionId: 's1' })).toHaveLength(total);
    expect(engine.checkNumberExists).toHaveBeenCalledTimes(checks);
  });
});
