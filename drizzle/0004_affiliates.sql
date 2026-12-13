CREATE TABLE `affiliates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(3) NOT NULL,
	`name` varchar(160) NOT NULL,
	`email` varchar(190),
	`phone` varchar(40),
	`language` enum('en','pt','es') NOT NULL DEFAULT 'en',
	`commission_mode` enum('percent','fixed') NOT NULL DEFAULT 'percent',
	`commission_pct` decimal(5,2) NOT NULL DEFAULT 0,
	`commission_fixed` json,
	`notes` text,
	`public_uid` varchar(32) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `affiliates_id` PRIMARY KEY(`id`),
	CONSTRAINT `affiliates_code` UNIQUE(`code`),
	CONSTRAINT `affiliates_uid` UNIQUE(`public_uid`)
);
--> statement-breakpoint
ALTER TABLE `projects` ADD `affiliate_id` int;--> statement-breakpoint
ALTER TABLE `projects` ADD `affiliate_commission` decimal(10,2);--> statement-breakpoint
ALTER TABLE `projects` ADD `affiliate_earned_at` datetime;--> statement-breakpoint
ALTER TABLE `projects` ADD `affiliate_paid_at` datetime;--> statement-breakpoint
CREATE INDEX `projects_affiliate` ON `projects` (`affiliate_id`);