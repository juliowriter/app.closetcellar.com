CREATE TABLE `email_checks` (
	`email` varchar(254) NOT NULL,
	`ok` boolean NOT NULL,
	`reason` varchar(120) NOT NULL DEFAULT '',
	`checked_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `email_checks_email` PRIMARY KEY(`email`)
);
--> statement-breakpoint
ALTER TABLE `photos` MODIFY COLUMN `shot_type` enum('door','door_open','inside','left','right','ceiling','other') NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `source` enum('seller','web') DEFAULT 'seller' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `visit_requested_at` datetime;--> statement-breakpoint
ALTER TABLE `projects` ADD `estimate_ack` json;--> statement-breakpoint
ALTER TABLE `users` ADD `web_code` varchar(16);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_web_code` UNIQUE(`web_code`);