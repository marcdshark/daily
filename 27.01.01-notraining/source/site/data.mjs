// The one list. Page, counter, groups, preview image and reply numbers all come from it.
export const META = { date: '2 Jan 2027', url: 'https://notraining-daily.marcdshark.com' };
export const GROUPS = [
  { id: 'on', title: 'On by default' },
  { id: 'check', title: 'Check yours' },
  { id: 'none', title: 'No switch' },
  { id: 'no', title: 'Say they don’t' },
];
// tick: there is a switch. url: only a link seen landing, or the company's own documented one. src: the source link.
const sw = (group, id, name, text, url, path, src, more = {}) => ({ group, id, name, text, url, path, src, tick: true, ...more });
const info = (group, id, name, text, src, more = {}) => ({ group, id, name, text, src, tick: false, ...more });
export const ROWS = [
  // On by default
  sw('on', 'x', 'X / Grok', 'Stops training Grok on your posts. On by default, per TechCrunch.', 'https://x.com/settings/grok_settings', 'Privacy › Grok', 'https://help.x.com/en/using-x/about-grok'),
  sw('on', 'linkedin', 'LinkedIn', 'Stops new training on your data. Not what was already used.', 'https://www.linkedin.com/mypreferences/d/settings/data-for-ai-improvement', 'Data privacy', 'https://www.linkedin.com/help/linkedin/answer/a6278444'),
  sw('on', 'github', 'GitHub Copilot', 'Stops training on your Copilot prompts and code. Free and Pro plans.', 'https://github.com/settings/copilot', 'Copilot › Privacy', 'https://docs.github.com/en/copilot/how-tos/manage-your-account/manage-policies'),
  sw('on', 'gemini', 'Gemini', 'Untick the chat box. Chats are still kept about 2 months.', 'https://myactivity.google.com/product/gemini', 'Gemini history', 'https://support.google.com/gemini/answer/13594961'),
  sw('on', 'chatgpt', 'ChatGPT', 'Stops new chats training it. Not thumbs feedback or Voice.', 'https://chatgpt.com/settings/data-controls', 'Data controls', 'https://help.openai.com/en/articles/7730893-data-controls-faq'),
  sw('on', 'perplexity', 'Perplexity', 'Stops new data being used. Not what was already collected.', 'https://www.perplexity.ai/account/preferences', 'Preferences', 'https://www.perplexity.ai/help-center/en/articles/11564572-data-collection-at-perplexity'),
  sw('on', 'mistral', 'Mistral Vibe', 'Stops your chats training it. API training has its own switch.', 'https://admin.mistral.ai', 'Vibe › Privacy', 'https://help.mistral.ai/en/articles/455207'),
  sw('on', 'deepseek', 'DeepSeek', 'Turn off “Improve the model for everyone”.', null, 'App settings, per guides', 'https://cdn.deepseek.com/policies/en-US/deepseek-terms-of-use.html', { srcLabel: 'terms' }),
  sw('on', 'grammarly', 'Grammarly', 'Stops your writing training it. Not usage data.', 'https://account.grammarly.com/security/privacy', 'Data Training', 'https://support.grammarly.com/hc/en-us/articles/25555503115277-Product-Improvement-and-Training-Control'),
  sw('on', 'figma', 'Figma', 'Stops content training. Starter and Professional teams.', null, 'Team settings › AI', 'https://help.figma.com/hc/en-us/articles/17725942479127-Control-AI-features-and-content-training', { admin: true }),
  sw('on', 'vercel', 'Vercel', 'Stops training from now on. Hobby and trial Pro teams.', null, 'Team › Data Preferences', 'https://vercel.com/changelog/updates-to-terms-of-service-march-2026'),
  sw('on', 'atlassian', 'Atlassian', 'Free and Standard: stops in-app data. Not metadata.', null, 'Security › Data contribution', 'https://www.atlassian.com/trust/ai/data-contribution/faqs', { admin: true }),
  sw('on', 'hubspot', 'HubSpot', 'Stops future model training. Not data enrichment.', null, 'AI › Access', 'https://knowledge.hubspot.com/account-management/hubspot-ai-mode-training', { admin: true }),
  sw('on', 'lovable', 'Lovable', 'Stops future training. Not models already built. Free and Pro.', 'https://lovable.dev/settings/account#privacy', 'Preferences', 'https://docs.lovable.dev/features/business/data-opt-out'),
  // Check yours
  sw('check', 'claude', 'Claude', 'You chose at signup. On: chats kept up to 5 years. Off: 30 days.', 'https://claude.ai/settings/data-privacy-controls', 'Privacy', 'https://privacy.claude.com/en/articles/12109829-how-do-i-change-my-model-improvement-privacy-settings'),
  sw('check', 'cursor', 'Cursor', 'Privacy Mode on: no training on your code or prompts.', null, 'Settings › General', 'https://cursor.com/data-use'),
  sw('check', 'replit', 'Replit', 'Pro: stops new content training models. Not running the service.', 'https://replit.com/settings/personalization', 'Personalization', 'https://docs.replit.com/legal-and-security-info/model-improvement'),
  sw('check', 'quora', 'Quora', 'Stops future LLM training. Not ranking or moderation models.', null, 'Settings › Privacy', 'https://help.quora.com/hc/en-us/articles/15205064557844-Can-I-opt-out-of-having-my-Quora-content-used-to-train-LLMs'),
  sw('check', 'medium', 'Medium', 'Asks AI firms not to train on your stories. A request only.', null, 'Settings, per guides', 'https://medium.com/blog/writers-you-now-have-more-control-over-how-ai-companies-use-your-stories-662788e7a6ae'),
  sw('check', 'substack', 'Substack', 'Tells AI tools not to train. Only works if they listen.', null, 'Publication › Privacy', 'https://support.substack.com/hc/en-us/articles/20382615953556-How-can-I-block-AI-from-using-my-Substack-publication-to-train-their-models'),
  sw('check', 'wordpress', 'WordPress.com', 'Asks AI platforms not to use your site. They have to honour it.', null, 'Settings › Reading', 'https://wordpress.com/support/privacy-settings/make-your-website-public/'),
  sw('check', 'tumblr', 'Tumblr', 'Stops sharing with partners, AI trainers included. Per blog.', null, 'Blog settings › Visibility', 'https://help.tumblr.com/knowledge-base/privacy-options/'),
  sw('check', 'pinterest', 'Pinterest', 'Stops Canvas training. Not other machine learning on Pins.', null, 'Privacy and data', 'https://help.pinterest.com/en/article/manage-genai-settings'),
  sw('check', 'discord', 'Discord', '“Use data to improve Discord”. Its effect on messages is unclear.', null, 'Data & Privacy', 'https://discord.com/privacy'),
  sw('check', 'otter', 'Otter', 'Turn off “Help improve Otter”. De-identified audio still trains.', null, 'Meetings › Feedback', 'https://otter.ai/privacy-policy', { srcLabel: 'policy' }),
  sw('check', 'canva', 'Canva', 'Covers AI training on your designs. Default not stated.', null, 'Settings › Privacy', 'https://www.canva.com/policies/privacy-policy/', { srcLabel: 'policy' }),
  sw('check', 'adobe', 'Adobe', 'Stops analysis of cloud files. Adobe says no generative training.', 'https://account.adobe.com/privacy', 'Content analysis', 'https://helpx.adobe.com/account/individual/terms-policies-and-regulations/content-analysis-faq.html'),
  sw('check', 'apple', 'Siri & Dictation', 'Stops sharing Siri audio. Apple says no training unless you opt in.', null, 'Privacy › Analytics', 'https://www.apple.com/legal/privacy/data/en/improve-siri-dictation/'),
  // No switch
  info('none', 'reddit', 'Reddit', 'Public posts can be licensed out. Deleting them is what’s left.', 'https://support.reddithelp.com/hc/en-us/articles/26410290525844-Public-Content-Policy', { srcLabel: 'policy' }),
  info('none', 'snapchat', 'Snapchat My AI', 'Your chats with My AI are used. You can only delete them.', 'https://values.snap.com/privacy/privacy-by-product/my-ai'),
  info('none', 'meta', 'Meta AI', 'No switch outside the EU and UK, per MIT Technology Review. Keep private things out of public posts.', 'https://www.technologyreview.com/2024/06/14/1093789/how-to-opt-out-of-meta-ai-training/', {
    meta: true, euText: 'No switch. In the EU and UK you can object: see “Your right to object” on Meta’s page.', euUrl: 'https://www.facebook.com/privacy/genai', srcLabel: 'source' }),
  info('none', 'slack', 'Slack', 'Only a workspace owner can opt out, by email to feedback@slack.com.', 'https://slack.com/trust/data-management/privacy-principles'),
  // Say they don't
  info('no', 'copilot', 'Microsoft Copilot', 'Says prompts, responses and files don’t train its models.', 'https://support.microsoft.com/en-us/privacy/microsoft-copilot/activity-history'),
  info('no', 'notion', 'Notion', 'Says customer data isn’t used to train models by default.', 'https://www.notion.com/help/notion-ai-security-practices'),
  info('no', 'zoom', 'Zoom', 'No training on audio, video or chat unless account settings allow it.', 'https://www.zoom.com/en/trust/terms/'),
  info('no', 'google', 'Google Photos & Gmail', 'Not used outside them without permission. Connecting Gemini changes that.', 'https://support.google.com/photos/answer/15344015'),
  info('no', 'miro', 'Miro', 'Collects AI use on Free plans, but says it trains no models on it.', 'https://help.miro.com/hc/en-us/articles/22874000865554-Miro-AI-quality-improvements'),
];
