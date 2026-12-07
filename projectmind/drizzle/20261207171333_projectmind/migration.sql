-- Adopt tables created by earlier ProjectMind servers in place.
CREATE TABLE IF NOT EXISTS `bugs` (
	`id` integer PRIMARY KEY,
	`title` text,
	`details` text,
	`module` text collate nocase
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `decisions` (
	`id` integer PRIMARY KEY,
	`title` text,
	`rationale` text,
	`module` text collate nocase
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `knowledge` (
	`id` integer PRIMARY KEY,
	`title` text,
	`body` text,
	`module` text collate nocase,
	`kind` text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `links` (
	`knowledge_id` integer,
	`target_type` text,
	`target_id` integer,
	CONSTRAINT `links_pk` PRIMARY KEY(`knowledge_id`, `target_type`, `target_id`),
	CONSTRAINT `fk_links_knowledge_id_knowledge_id_fk` FOREIGN KEY (`knowledge_id`) REFERENCES `knowledge`(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `sessions` (
	`id` integer PRIMARY KEY,
	`summary` text,
	`next_step` text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `tasks` (
	`id` integer PRIMARY KEY,
	`title` text,
	`module` text collate nocase,
	`status` text DEFAULT 'todo'
);
