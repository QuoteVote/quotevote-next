import {
  formatEmailUsernameReport,
  generateNeutralHandle,
  isEmailShaped,
  isUnsafeUsername,
  remediateEmailUsernames,
} from '~/data/utils/emailUsernames';
import { isValidUsername } from '~/data/utils/usernames';

type FakeUser = {
  id: string;
  username: string | null;
  name: string | null;
  password: string | null;
  email: string;
};
type FakeMessage = { id: string; userId: string; userName: string | null };

/** In-memory stand-in for the two collections the fix touches, with fictional data. */
function fakePrisma(users: FakeUser[], messages: FakeMessage[] = []) {
  const finished = (u: FakeUser) => u.password !== null;
  const user = {
    findMany: jest.fn(async ({ where }: { where: { username: { contains: string } } }) =>
      users
        .filter((u) => finished(u) && (u.username ?? '').includes(where.username.contains))
        .map((u) => ({ id: u.id, username: u.username, name: u.name }))
    ),
    findFirst: jest.fn(async ({ where }: { where: { username: { equals: string } } }) => {
      const wanted = where.username.equals.toLowerCase();
      const hit = users.find((u) => (u.username ?? '').toLowerCase() === wanted);
      return hit ? { id: hit.id } : null;
    }),
    findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
      const hit = users.find((u) => u.id === where.id);
      return hit ? { name: hit.name, username: hit.username } : null;
    }),
    updateMany: jest.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string; username: string | null };
        data: Partial<FakeUser>;
      }) => {
        const hit = users.find((u) => u.id === where.id && u.username === where.username);
        if (!hit) return { count: 0 };
        Object.assign(hit, data);
        return { count: 1 };
      }
    ),
  };
  const message = {
    findMany: jest.fn(async () => {
      const ids = new Set(
        messages.filter((m) => (m.userName ?? '').includes('@')).map((m) => m.userId)
      );
      return [...ids].map((userId) => ({ userId }));
    }),
    updateMany: jest.fn(
      async ({ where, data }: { where: { userId: string }; data: { userName: string } }) => {
        let count = 0;
        for (const m of messages) {
          if (m.userId === where.userId && (m.userName ?? '').includes('@')) {
            m.userName = data.userName;
            count += 1;
          }
        }
        return { count };
      }
    ),
  };
  return { prisma: { user, message } as never, user, message, users, messages };
}

/** Random bytes that give `member_aaaaaaaa`, then `member_bbbbbbbb`, and so on. */
function steppedRandom() {
  let n = 0;
  return (size: number) => Buffer.alloc(size, n++);
}

const id = (n: number) => n.toString(16).padStart(24, '0');

describe('email-shaped usernames (#942)', () => {
  describe('helpers', () => {
    it.each(['someone@example.test', 'a@b', '@handle'])('treats %p as unsafe', (u) => {
      expect(isUnsafeUsername(u)).toBe(true);
    });

    it.each(['alice', 'old.name', '', null, undefined])('treats %p as safe', (u) => {
      expect(isUnsafeUsername(u)).toBe(false);
    });

    it('spots display names that are email addresses', () => {
      expect(isEmailShaped(' someone@example.test ')).toBe(true);
      expect(isEmailShaped('Ann @ Campus')).toBe(false);
      expect(isEmailShaped('Ann')).toBe(false);
      expect(isEmailShaped(null)).toBe(false);
    });

    it('makes neutral handles that follow the username rule', () => {
      for (let i = 0; i < 50; i += 1) {
        const handle = generateNeutralHandle();
        expect(handle).toMatch(/^member_[a-z0-9]{8}$/);
        expect(isValidUsername(handle)).toBe(true);
      }
    });
  });

  describe('dry run', () => {
    it('only counts finished accounts with an unsafe username and changes nothing', async () => {
      const f = fakePrisma([
        { id: id(1), username: 'ann@example.test', name: 'Ann', password: 'h', email: 'a@x.test' },
        { id: id(2), username: 'bo@example.test', name: null, password: 'h', email: 'b@x.test' },
        { id: id(3), username: 'cy@example.test', name: null, password: null, email: 'c@x.test' },
        { id: id(4), username: 'dee', name: 'Dee', password: 'h', email: 'd@x.test' },
      ]);

      const report = await remediateEmailUsernames(f.prisma);

      expect(report).toMatchObject({ write: false, affected: 2, renamed: 0 });
      expect(f.user.updateMany).not.toHaveBeenCalled();
      expect(f.message.updateMany).not.toHaveBeenCalled();
      expect(f.users.map((u) => u.username)).toEqual([
        'ann@example.test',
        'bo@example.test',
        'cy@example.test',
        'dee',
      ]);
    });

    it('prints counts only, never usernames or addresses', async () => {
      const f = fakePrisma([
        { id: id(1), username: 'ann@example.test', name: 'Ann', password: 'h', email: 'a@x.test' },
      ]);
      const text = formatEmailUsernameReport(await remediateEmailUsernames(f.prisma));

      expect(text).toContain('dry run');
      expect(text).toContain(': 1');
      expect(text).not.toMatch(/@|example|ann|0{20}/i);
    });
  });

  describe('with --write', () => {
    it('gives each affected account a new neutral username and leaves the rest alone', async () => {
      const f = fakePrisma([
        { id: id(1), username: 'ann@example.test', name: 'Ann', password: 'h', email: 'a@x.test' },
        {
          id: id(2),
          username: 'bo@example.test',
          name: 'bo@example.test',
          password: 'h',
          email: 'b@x.test',
        },
        { id: id(3), username: 'cy@example.test', name: null, password: null, email: 'c@x.test' },
        { id: id(4), username: 'dee', name: 'Dee', password: 'h', email: 'd@x.test' },
      ]);

      const report = await remediateEmailUsernames(f.prisma, {
        write: true,
        random: steppedRandom(),
      });

      expect(report).toMatchObject({ affected: 2, renamed: 2, namesReplaced: 1, skipped: 0 });
      const [ann, bo, cy, dee] = f.users;
      expect(ann).toMatchObject({ id: id(1), username: 'member_aaaaaaaa', name: 'Ann' });
      expect(bo).toMatchObject({ id: id(2), username: 'member_bbbbbbbb', name: 'member_bbbbbbbb' });
      // Unfinished invitations keep their onboarding data; other accounts are untouched.
      expect(cy.username).toBe('cy@example.test');
      expect(dee).toMatchObject({ username: 'dee', name: 'Dee' });
      // Sign-in email and password are never touched.
      expect(f.users.map((u) => [u.email, u.password])).toEqual([
        ['a@x.test', 'h'],
        ['b@x.test', 'h'],
        ['c@x.test', null],
        ['d@x.test', 'h'],
      ]);
      for (const call of f.user.updateMany.mock.calls) {
        expect(Object.keys(call[0].data).sort()).toEqual(expect.arrayContaining(['username']));
        expect(Object.keys(call[0].data).every((k) => k === 'username' || k === 'name')).toBe(true);
      }
    });

    it('never reuses a username that is already taken', async () => {
      const f = fakePrisma([
        { id: id(1), username: 'member_aaaaaaaa', name: null, password: 'h', email: 'z@x.test' },
        { id: id(2), username: 'ann@example.test', name: null, password: 'h', email: 'a@x.test' },
      ]);

      await remediateEmailUsernames(f.prisma, { write: true, random: steppedRandom() });

      expect(f.users[1].username).toBe('member_bbbbbbbb');
    });

    it('stops rather than guess when no free username turns up', async () => {
      const f = fakePrisma([
        { id: id(1), username: 'member_aaaaaaaa', name: null, password: 'h', email: 'z@x.test' },
        { id: id(2), username: 'ann@example.test', name: null, password: 'h', email: 'a@x.test' },
      ]);

      await expect(
        remediateEmailUsernames(f.prisma, { write: true, random: (n) => Buffer.alloc(n, 0) })
      ).rejects.toThrow('Could not find a free username');
      expect(f.users[1].username).toBe('ann@example.test');
    });

    it('leaves an account alone if its username changed while the fix ran', async () => {
      const f = fakePrisma([
        { id: id(1), username: 'ann@example.test', name: null, password: 'h', email: 'a@x.test' },
      ]);
      // The member picks a new username between the read and the write.
      f.user.findMany.mockImplementationOnce(async () => {
        const rows = [{ id: id(1), username: 'ann@example.test', name: null }];
        f.users[0].username = 'ann_picked';
        return rows;
      });

      const report = await remediateEmailUsernames(f.prisma, {
        write: true,
        random: steppedRandom(),
      });

      expect(report).toMatchObject({ renamed: 0, skipped: 1 });
      expect(f.users[0].username).toBe('ann_picked');
    });

    it('is safe to run again: a second run finds nothing to change', async () => {
      const f = fakePrisma([
        { id: id(1), username: 'ann@example.test', name: null, password: 'h', email: 'a@x.test' },
      ]);

      await remediateEmailUsernames(f.prisma, { write: true, random: steppedRandom() });
      const again = await remediateEmailUsernames(f.prisma, { write: true });

      expect(again).toMatchObject({ affected: 0, renamed: 0, messagesUpdated: 0 });
      expect(f.users[0].username).toBe('member_aaaaaaaa');
    });

    it('replaces email addresses copied onto chat messages with the current name', async () => {
      const f = fakePrisma(
        [
          { id: id(1), username: 'ann@example.test', name: null, password: 'h', email: 'a@x.test' },
          { id: id(2), username: 'dee', name: 'Dee', password: 'h', email: 'd@x.test' },
        ],
        [
          { id: 'm1', userId: id(1), userName: 'ann@example.test' },
          { id: 'm2', userId: id(1), userName: 'ann@example.test' },
          { id: 'm3', userId: id(2), userName: 'Dee' },
        ]
      );

      const report = await remediateEmailUsernames(f.prisma, {
        write: true,
        random: steppedRandom(),
      });

      expect(report.messagesUpdated).toBe(2);
      expect(f.messages.map((m) => m.userName)).toEqual([
        'member_aaaaaaaa',
        'member_aaaaaaaa',
        'Dee',
      ]);
    });

    it('finishes message names on a rerun if an earlier run stopped part way', async () => {
      const f = fakePrisma(
        [{ id: id(1), username: 'member_kept1234', name: null, password: 'h', email: 'a@x.test' }],
        [{ id: 'm1', userId: id(1), userName: 'ann@example.test' }]
      );

      const report = await remediateEmailUsernames(f.prisma, { write: true });

      expect(report).toMatchObject({ affected: 0, messagesUpdated: 1 });
      expect(f.messages[0].userName).toBe('member_kept1234');
    });

    it('leaves a message copy alone when the sender has no safe name to use', async () => {
      const f = fakePrisma(
        [{ id: id(1), username: 'cy@example.test', name: null, password: null, email: 'c@x.test' }],
        [{ id: 'm1', userId: id(1), userName: 'cy@example.test' }]
      );

      const report = await remediateEmailUsernames(f.prisma, { write: true });

      expect(report.messagesUpdated).toBe(0);
      expect(f.message.updateMany).not.toHaveBeenCalled();
    });
  });
});
