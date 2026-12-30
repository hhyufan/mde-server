import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';

/**
 * 本地账号密码策略。
 * 目前主要复用认证服务中的邮箱密码校验逻辑。
 */
@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  /** 将本地凭据校验委托给认证服务。 */
  constructor(private authService: AuthService) {
    super({ usernameField: 'email' });
  }

  /** 校验表单中的邮箱和密码。 */
  async validate(email: string, password: string): Promise<any> {
    const user = await this.authService.validateUser(email, password);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return user;
  }
}
