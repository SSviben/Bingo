import { DataTypes, Model } from 'sequelize';
import { sequelize } from '..';
import {
  BlogPostAttributes,
  BlogPostCreationAttributes,
} from '../../interfaces';

export class BlogPost
  extends Model<BlogPostAttributes, BlogPostCreationAttributes>
  implements BlogPostAttributes
{
  public id!: string;
  public title!: string;
  public slug!: string;
  public description!: string;
  public body!: string;
  public tags!: string[];
  public cover_image?: string | null;
  public author!: string;
  public draft!: boolean;
  public published_at?: Date | null;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

BlogPost.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    body: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    tags: {
      type: DataTypes.ARRAY(DataTypes.STRING),
      allowNull: false,
      defaultValue: [],
    },
    cover_image: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    author: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'Health Bingo',
    },
    draft: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    published_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  { sequelize, tableName: 'blog_posts', underscored: true }
);

export default BlogPost;
