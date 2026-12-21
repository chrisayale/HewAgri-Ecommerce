import { DataTypes, Model } from 'sequelize'
import { connect } from '../__databases/connecte'

/**
 * Articles du blog de l'e-commerce (kivugreen.cd/blog) - écrits et publiés
 * par le super_admin depuis l'admin, voir controller.blog.ts. Table créée en
 * production par migrate-blog.js.
 */
export interface IArticleBlog {
    id?: number
    titre: string
    slug: string
    categorie: string
    resume: string
    contenu: string
    image?: string | null
    auteur?: string | null
    statut: string
    publie_le?: Date | null
    createdby?: number | null
}

export interface ArticleBlog extends Model<IArticleBlog>, IArticleBlog { }

export const ArticlesBlog = connect.define<ArticleBlog>('__tbl_ecom_blog_articles', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    titre: { type: DataTypes.STRING(200), allowNull: false },
    slug: { type: DataTypes.STRING(120), allowNull: false, unique: true },
    categorie: { type: DataTypes.STRING(30), allowNull: false },
    resume: { type: DataTypes.STRING(400), allowNull: false },
    contenu: { type: DataTypes.TEXT('medium'), allowNull: false },
    image: { type: DataTypes.STRING, allowNull: true },
    auteur: { type: DataTypes.STRING(120), allowNull: true },
    statut: { type: DataTypes.STRING(15), allowNull: false, defaultValue: 'brouillon' },
    publie_le: { type: DataTypes.DATE, allowNull: true },
    createdby: { type: DataTypes.INTEGER, allowNull: true },
}, { paranoid: true, timestamps: true, freezeTableName: true });
