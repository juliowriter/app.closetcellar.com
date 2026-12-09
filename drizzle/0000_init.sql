CREATE TABLE `catalog_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`type` enum('wood','rack','display','door','lighting','cooling','addon') NOT NULL,
	`name` varchar(160) NOT NULL,
	`attrs` json NOT NULL,
	`price` decimal(10,2) NOT NULL DEFAULT 0,
	`cost` decimal(10,2),
	`render_description` varchar(400) NOT NULL DEFAULT '',
	`images` json NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`sort` int NOT NULL DEFAULT 0,
	`placeholder` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `catalog_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `clients` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`phone` varchar(40),
	`email` varchar(190),
	`address` varchar(300),
	`language` enum('en','pt','es') NOT NULL DEFAULT 'en',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `clients_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`type` varchar(60) NOT NULL,
	`payload` json NOT NULL,
	`status` enum('pending','running','done','failed') NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`run_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`locked_until` datetime,
	`last_error` text,
	`dedupe_key` varchar(160),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `jobs_id` PRIMARY KEY(`id`),
	CONSTRAINT `jobs_dedupe` UNIQUE(`dedupe_key`)
);
--> statement-breakpoint
CREATE TABLE `messages_log` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`channel` varchar(20) NOT NULL,
	`to_addr` varchar(190) NOT NULL,
	`subject` varchar(255),
	`status` varchar(20) NOT NULL,
	`error` text,
	`project_id` int,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `messages_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`project_id` int,
	`type` varchar(40) NOT NULL,
	`data` json,
	`read_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `packages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`name` varchar(80) NOT NULL,
	`copy` json NOT NULL,
	`climate` boolean NOT NULL DEFAULT false,
	`min_price` decimal(10,2) NOT NULL DEFAULT 0,
	`defaults` json NOT NULL,
	`install_days` varchar(40) NOT NULL DEFAULT '1–2',
	`active` boolean NOT NULL DEFAULT true,
	`sort` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `packages_id` PRIMARY KEY(`id`),
	CONSTRAINT `packages_code` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `password_tokens` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`token_hash` char(64) NOT NULL,
	`purpose` enum('reset','invite') NOT NULL,
	`expires_at` datetime NOT NULL,
	`used_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `password_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `password_tokens_hash` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`shot_type` enum('door','inside','left','right','ceiling','other') NOT NULL,
	`file_key` varchar(255) NOT NULL,
	`thumb_key` varchar(255) NOT NULL,
	`width` int,
	`height` int,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `photos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`client_id` int NOT NULL,
	`seller_id` int NOT NULL,
	`location` enum('hallway','pantry','under_stairs','foyer','dining','game_room','other') NOT NULL DEFAULT 'hallway',
	`package_id` int,
	`status` enum('draft','sent','accepted','deposit_paid','scheduled','installed','lost') NOT NULL DEFAULT 'draft',
	`notes` text,
	`library_consent` boolean NOT NULL DEFAULT false,
	`measurements` json,
	`selections` json,
	`discount_pct` decimal(5,2) NOT NULL DEFAULT 0,
	`style_ref_id` int,
	`public_token` varchar(32) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `projects_id` PRIMARY KEY(`id`),
	CONSTRAINT `projects_token` UNIQUE(`public_token`)
);
--> statement-breakpoint
CREATE TABLE `quote_events` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`type` varchar(40) NOT NULL,
	`data` json,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `quote_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quotes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`version` int NOT NULL,
	`source` enum('seller','client') NOT NULL DEFAULT 'seller',
	`result` json NOT NULL,
	`snapshot` json NOT NULL,
	`total` decimal(10,2) NOT NULL,
	`sent_at` datetime,
	`accepted_at` datetime,
	`valid_until` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `quotes_id` PRIMARY KEY(`id`),
	CONSTRAINT `quotes_project_version` UNIQUE(`project_id`,`version`)
);
--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`rl_key` varchar(191) NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	`expires_at` datetime NOT NULL,
	CONSTRAINT `rate_limits_rl_key` PRIMARY KEY(`rl_key`)
);
--> statement-breakpoint
CREATE TABLE `reference_images` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(160) NOT NULL DEFAULT '',
	`file_key` varchar(255) NOT NULL,
	`thumb_key` varchar(255) NOT NULL,
	`kind` enum('real','concept') NOT NULL DEFAULT 'concept',
	`tags` json NOT NULL,
	`source_project_id` int,
	`source_rendering_id` int,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `reference_images_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `renderings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`project_id` int NOT NULL,
	`batch_id` varchar(32) NOT NULL,
	`status` enum('queued','running','done','failed') NOT NULL DEFAULT 'queued',
	`prompt` mediumtext NOT NULL,
	`model` varchar(120) NOT NULL,
	`params` json NOT NULL,
	`door_state` enum('open','closed') NOT NULL DEFAULT 'closed',
	`aspect` enum('square','portrait') NOT NULL DEFAULT 'square',
	`labeled` boolean NOT NULL DEFAULT true,
	`prediction_id` varchar(80),
	`file_key` varchar(255),
	`thumb_key` varchar(255),
	`cost_usd` decimal(8,4) NOT NULL DEFAULT 0,
	`favorite` boolean NOT NULL DEFAULT false,
	`deleted_at` datetime,
	`error` text,
	`created_by` int,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `renderings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` char(32) NOT NULL,
	`user_id` int NOT NULL,
	`ip` varchar(64),
	`user_agent` varchar(255),
	`expires_at` datetime NOT NULL,
	`revoked_at` datetime,
	`last_seen_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`skey` varchar(60) NOT NULL,
	`value` json NOT NULL,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `settings_skey` PRIMARY KEY(`skey`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`email` varchar(190) NOT NULL,
	`phone` varchar(40),
	`password_hash` varchar(255),
	`role` enum('admin','seller') NOT NULL DEFAULT 'seller',
	`locale` enum('en','pt','es') NOT NULL DEFAULT 'en',
	`active` boolean NOT NULL DEFAULT true,
	`token_version` int NOT NULL DEFAULT 0,
	`last_login_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE INDEX `catalog_type` ON `catalog_items` (`type`,`active`,`sort`);--> statement-breakpoint
CREATE INDEX `jobs_due` ON `jobs` (`status`,`run_at`);--> statement-breakpoint
CREATE INDEX `notifications_user` ON `notifications` (`user_id`,`read_at`);--> statement-breakpoint
CREATE INDEX `photos_project` ON `photos` (`project_id`);--> statement-breakpoint
CREATE INDEX `projects_seller` ON `projects` (`seller_id`);--> statement-breakpoint
CREATE INDEX `projects_status` ON `projects` (`status`);--> statement-breakpoint
CREATE INDEX `quote_events_project` ON `quote_events` (`project_id`);--> statement-breakpoint
CREATE INDEX `renderings_project` ON `renderings` (`project_id`);--> statement-breakpoint
CREATE INDEX `renderings_created` ON `renderings` (`created_at`);--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);