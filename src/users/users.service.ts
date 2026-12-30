import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User } from './schemas/user.schema';

/**
 * 封装本地登录与 OAuth 登录共用的用户查询和创建流程。
 */
@Injectable()
export class UsersService {
  /** 注入持久化用户和设备令牌的模型。 */
  constructor(@InjectModel(User.name) private userModel: Model<User>) {}

  /** 用小写邮箱查找用户，未注册时返回空值。 */
  async findByEmail(email: string): Promise<User | null> {
    return this.userModel.findOne({ email: email.toLowerCase() });
  }

  /** 为认证守卫和控制器按 MongoDB 主键查找用户。 */
  async findById(id: string): Promise<User | null> {
    return this.userModel.findById(id);
  }

  /** 通过刷新令牌摘要定位所属账号。 */
  async findByRefreshTokenHash(tokenHash: string): Promise<User | null> {
    return this.userModel.findOne({ 'refreshTokens.tokenHash': tokenHash }).select('+refreshTokens');
  }

  /** 记录设备的令牌摘要和到期时间，清理过期记录。 */
  async addRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const createdAt = new Date();
    await this.userModel.updateOne(
      { _id: userId },
      [
        {
          $set: {
            refreshTokens: {
              $concatArrays: [
                {
                  $filter: {
                    input: { $ifNull: ['$refreshTokens', []] },
                    as: 'token',
                    cond: { $gt: ['$$token.expiresAt', '$$NOW'] },
                  },
                },
                [{ tokenHash, expiresAt, createdAt }],
              ],
            },
          },
        },
      ],
    );
  }

  /** 原子替换匹配的旧令牌，未命中旧记录时返回失败。 */
  async rotateRefreshToken(
    userId: string,
    oldHash: string,
    newHash: string,
    expiresAt: Date,
  ): Promise<boolean> {
    const createdAt = new Date();
    const result = await this.userModel.updateOne(
      { _id: userId, 'refreshTokens.tokenHash': oldHash },
      [
        {
          $set: {
            refreshTokens: {
              $concatArrays: [
                {
                  $filter: {
                    input: { $ifNull: ['$refreshTokens', []] },
                    as: 'token',
                    cond: {
                      $and: [
                        { $ne: ['$$token.tokenHash', oldHash] },
                        { $gt: ['$$token.expiresAt', '$$NOW'] },
                      ],
                    },
                  },
                },
                [{ tokenHash: newHash, expiresAt, createdAt }],
              ],
            },
          },
        },
      ],
    );
    return result.modifiedCount === 1;
  }

  /** 仅从账号中移除匹配的设备令牌。 */
  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await this.userModel.updateOne(
      { 'refreshTokens.tokenHash': tokenHash },
      { $pull: { refreshTokens: { tokenHash } } },
    );
  }

  /** 创建已在认证层完成密码散列的本地账号。 */
  async create(data: { email: string; username: string; passwordHash: string }): Promise<User> {
    return this.userModel.create(data);
  }

  /** 按授权提供方和外部账号标识复用用户，不存在时创建。 */
  async findOrCreateOAuth(data: {
    email: string;
    username: string;
    avatar?: string;
    oauthProvider: string;
    oauthId: string;
  }): Promise<User> {
    let user = await this.userModel.findOne({
      oauthProvider: data.oauthProvider,
      oauthId: data.oauthId,
    });
    if (!user) {
      user = await this.userModel.create({ ...data, passwordHash: null });
    }
    return user;
  }
}
