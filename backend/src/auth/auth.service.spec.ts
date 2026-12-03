import { jest } from '@jest/globals';
import { PasswordHasher } from '@nestjs/authentication';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { Role } from '../common/enums/role.enum';
import { UserStatus } from '../common/enums/user-status.enum';
import type { User } from '../users/entities/user.entity';
import type { UsersService } from '../users/users.service';
import type { AuthService } from './auth.service';
import type { AuthTokenProvider } from './provider/auth-token.provider';
import type { LoginResponse } from './interfaces/login-response.interface';
import { LoginDto } from './dto/login.dto';

jest.unstable_mockModule('../users/entities/user.entity', () => ({
  User: class User {},
}));
jest.unstable_mockModule('../users/users.service', () => ({
  UsersService: class UsersService {},
}));
jest.unstable_mockModule('./provider/auth-token.provider', () => ({
  AuthTokenProvider: class AuthTokenProvider {},
}));

describe('AuthService.login', (): void => {
  let service: AuthService;
  let module: TestingModule;
  let user: User;
  let Service: typeof import('./auth.service').AuthService;
  let UserEntity: typeof import('../users/entities/user.entity').User;
  let UsersServiceClass: typeof import('../users/users.service').UsersService;
  let AuthTokenProviderClass: typeof import('./provider/auth-token.provider').AuthTokenProvider;
  const findUser = jest.fn<UsersService['findByUsernameWithPassword']>();
  const verify = jest.fn<PasswordHasher['verify']>();
  const issue = jest.fn<AuthTokenProvider['issue']>();
  const dto: LoginDto = {
    username: 'tuitenduy',
    password: 'Test-password-123!',
  };
  const tokenResponse: LoginResponse = {
    accessToken: 'test-access-token',
    expiresIn: 1800,
    tokenType: 'Bearer',
  };

  beforeAll(async (): Promise<void> => {
    Service = (await import('./auth.service.js')).AuthService;
    UserEntity = (await import('../users/entities/user.entity.js')).User;
    UsersServiceClass = (await import('../users/users.service.js'))
      .UsersService;
    AuthTokenProviderClass = (await import('./provider/auth-token.provider.js'))
      .AuthTokenProvider;
    module = await Test.createTestingModule({
      providers: [
        Service,
        {
          provide: UsersServiceClass,
          useValue: { findByUsernameWithPassword: findUser },
        },
        { provide: PasswordHasher, useValue: { verify: verify } },
        { provide: AuthTokenProviderClass, useValue: { issue: issue } },
      ],
    }).compile();
    service = module.get(Service);
  });

  afterAll(async (): Promise<void> => {
    await module.close();
  });

  beforeEach((): void => {
    findUser.mockReset();
    verify.mockReset();
    issue.mockReset();
    user = new UserEntity();
    user.id = '8c1de0c4-d314-419b-9610-df2ba1677ae0';
    user.username = dto.username;
    user.passwordHash = 'test-password-hash';
    user.role = Role.CUSTOMER;
    user.status = UserStatus.ACTIVE;
    user.hotelId = null;
    findUser.mockResolvedValue(user);
    verify.mockResolvedValue(true);
    issue.mockResolvedValue(tokenResponse);
  });

  it.each([Role.CUSTOMER, Role.STAFF, Role.MANAGER, Role.ADMIN])(
    'allows active %s accounts with a valid password and returns only token data',
    async (role: Role): Promise<void> => {
      user.role = role;
      if (role === Role.STAFF || role === Role.MANAGER) {
        user.hotelId = 'hotel-id';
      }
      const response: LoginResponse = await service.login(dto);
      expect(findUser).toHaveBeenCalledWith(dto.username);
      expect(verify).toHaveBeenCalledWith(dto.password, user.passwordHash);
      expect(issue).toHaveBeenCalledWith(user);
      expect(response).toEqual(tokenResponse);
      expect(response).not.toHaveProperty('password');
      expect(response).not.toHaveProperty('passwordHash');
    },
  );

  it('rejects an incorrect password without issuing a token', async (): Promise<void> => {
    verify.mockResolvedValue(false);
    await expect(service.login(dto)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(issue).not.toHaveBeenCalled();
  });

  it('rejects missing accounts with the same message as incorrect passwords', async (): Promise<void> => {
    findUser.mockResolvedValue(null);
    verify.mockResolvedValue(false);
    await expect(service.login(dto)).rejects.toThrow(
      'Tên đăng nhập hoặc mật khẩu không đúng',
    );
    expect(issue).not.toHaveBeenCalled();
  });

  it.each([Role.CUSTOMER, Role.STAFF, Role.MANAGER, Role.ADMIN])(
    'reports a locked %s account only after verifying the password and never issues a token',
    async (role: Role): Promise<void> => {
      user.role = role;
      user.status = UserStatus.INACTIVE;
      await expect(service.login(dto)).rejects.toEqual(
        new ForbiddenException('Tài khoản đã bị khóa'),
      );
      expect(verify).toHaveBeenCalledWith(dto.password, user.passwordHash);
      expect(issue).not.toHaveBeenCalled();
    },
  );

  it('keeps the credentials error for an incorrect password on a locked account', async (): Promise<void> => {
    user.status = UserStatus.INACTIVE;
    verify.mockResolvedValue(false);
    await expect(service.login(dto)).rejects.toEqual(
      new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không đúng'),
    );
    expect(issue).not.toHaveBeenCalled();
  });

  it('does not verify or issue tokens when account lookup fails', async (): Promise<void> => {
    const error: Error = new Error('Database unavailable');
    findUser.mockRejectedValue(error);
    await expect(service.login(dto)).rejects.toBe(error);
    expect(verify).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it('does not issue tokens when password verification fails unexpectedly', async (): Promise<void> => {
    const error: Error = new Error('Password verification unavailable');
    verify.mockRejectedValue(error);
    await expect(service.login(dto)).rejects.toBe(error);
    expect(issue).not.toHaveBeenCalled();
  });

  it('propagates token issuance failures instead of reporting successful login', async (): Promise<void> => {
    const error: Error = new Error('Token service unavailable');
    issue.mockRejectedValue(error);
    await expect(service.login(dto)).rejects.toBe(error);
  });
});
