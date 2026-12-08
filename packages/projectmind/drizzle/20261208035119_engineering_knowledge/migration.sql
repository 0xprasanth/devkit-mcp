ALTER TABLE `decisions` ADD `status` text DEFAULT 'accepted' NOT NULL;--> statement-breakpoint
ALTER TABLE `decisions` ADD `context` text;--> statement-breakpoint
ALTER TABLE `decisions` ADD `consequences` text;
--> statement-breakpoint
-- Index both record types in one FTS5 corpus so their relevance scores are comparable.
CREATE VIRTUAL TABLE engineering_fts USING fts5(
  type UNINDEXED, id UNINDEXED, module UNINDEXED, title, body, tokenize = 'unicode61'
);
--> statement-breakpoint
INSERT INTO engineering_fts(type, id, module, title, body)
SELECT 'knowledge', id, module, title, coalesce(body, '') FROM knowledge;
--> statement-breakpoint
CREATE TRIGGER knowledge_fts_insert AFTER INSERT ON knowledge BEGIN
  INSERT INTO engineering_fts(type, id, module, title, body) VALUES ('knowledge', new.id, new.module, new.title, coalesce(new.body, ''));
END;
--> statement-breakpoint
CREATE TRIGGER knowledge_fts_update AFTER UPDATE ON knowledge BEGIN
  DELETE FROM engineering_fts WHERE type = 'knowledge' AND id = old.id;
  INSERT INTO engineering_fts(type, id, module, title, body) VALUES ('knowledge', new.id, new.module, new.title, coalesce(new.body, ''));
END;
--> statement-breakpoint
CREATE TRIGGER knowledge_fts_delete AFTER DELETE ON knowledge BEGIN
  DELETE FROM engineering_fts WHERE type = 'knowledge' AND id = old.id;
END;
--> statement-breakpoint
INSERT INTO engineering_fts(type, id, module, title, body)
SELECT 'decision', id, module, title, coalesce(rationale, '') || char(10) || coalesce(context, '') || char(10) || coalesce(consequences, '') FROM decisions;
--> statement-breakpoint
CREATE TRIGGER decisions_fts_insert AFTER INSERT ON decisions BEGIN
  INSERT INTO engineering_fts(type, id, module, title, body) VALUES ('decision', new.id, new.module, new.title, coalesce(new.rationale, '') || char(10) || coalesce(new.context, '') || char(10) || coalesce(new.consequences, ''));
END;
--> statement-breakpoint
CREATE TRIGGER decisions_fts_update AFTER UPDATE ON decisions BEGIN
  DELETE FROM engineering_fts WHERE type = 'decision' AND id = old.id;
  INSERT INTO engineering_fts(type, id, module, title, body) VALUES ('decision', new.id, new.module, new.title, coalesce(new.rationale, '') || char(10) || coalesce(new.context, '') || char(10) || coalesce(new.consequences, ''));
END;
--> statement-breakpoint
CREATE TRIGGER decisions_fts_delete AFTER DELETE ON decisions BEGIN
  DELETE FROM engineering_fts WHERE type = 'decision' AND id = old.id;
END;
