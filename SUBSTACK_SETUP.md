# Ativação da integração com o Substack

A integração já está implementada e permanece inativa enquanto `SUBSTACK_FEED_URL` não estiver configurada. Os artigos estáticos atuais continuam funcionando normalmente.

Quando o Felipe criar a publicação:

1. Copie a URL pública do Substack, por exemplo `https://nomedapublicacao.substack.com`.
2. Na Vercel, abra **Settings → Environment Variables** do projeto.
3. Crie `SUBSTACK_FEED_URL` com o valor `https://nomedapublicacao.substack.com/feed`.
4. Confirme `SITE_URL` como `https://www.quege.adv.br`.
5. Faça um novo deploy.

Após a ativação:

- novos textos aparecem automaticamente no início da grade do blog;
- a leitura ocorre dentro do site da Quege;
- cada texto recebe URL compartilhável em `/artigo/slug-do-texto`;
- título, descrição, imagem, Open Graph e schema `BlogPosting` são gerados automaticamente;
- o sitemap passa a incluir os textos do Substack.
