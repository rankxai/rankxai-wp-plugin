<?php
/**
 * Activation, deactivation, and the small options read on every request.
 *
 * A missing or non-autoloaded option costs a query on every request, so these
 * are stored once and autoloaded.
 *
 * @package RankXAI
 */

defined( 'ABSPATH' ) || exit;

/**
 * Plugin lifecycle.
 */
class RankXAI_Lifecycle {

	/**
	 * Hooks.
	 */
	public static function init() {
		// Updates run no activation hook, so also check on admin pages.
		add_action( 'admin_init', array( __CLASS__, 'ensure_options' ) );
	}

	/** Every scheduled event this plugin creates. */
	const CRON_HOOKS = array( 'rankxai_scan_batch', 'rankxai_scan_weekly', 'rankxai_confirm_redirect', 'rankxai_product_check_batch', 'rankxai_send_product_events' );

	/**
	 * The plugin was activated.
	 */
	public static function activate() {
		self::ensure_options();
		RankXAI_Scan::on_activate();
	}

	/**
	 * The plugin was deactivated: disconnect, and leave nothing scheduled, on every site when network-deactivated.
	 *
	 * @param bool $network_wide Whether it was deactivated for the whole network.
	 */
	public static function deactivate( $network_wide = false ) {
		if ( ! is_multisite() || ! $network_wide ) {
			self::deactivate_site();
			return;
		}
		$batch  = 100;
		$offset = 0;
		do {
			$site_ids = get_sites(
				array(
					'fields'                 => 'ids',
					'number'                 => $batch,
					'offset'                 => $offset,
					'update_site_meta_cache' => false,
				)
			);
			foreach ( $site_ids as $site_id ) {
				switch_to_blog( $site_id );
				self::deactivate_site();
				restore_current_blog();
			}
			$found   = count( $site_ids );
			$offset += $batch;
		} while ( $found === $batch );
	}

	/**
	 * Disconnect this site, remove the RankX AI role, and unschedule its events.
	 */
	private static function deactivate_site() {
		RankXAI_Connection::on_deactivate();
		remove_role( RankXAI_Connector::ROLE );
		RankXAI_Scan::on_deactivate();
		// Every event of each hook, including those scheduled with arguments.
		foreach ( self::CRON_HOOKS as $hook ) {
			wp_unschedule_hook( $hook );
		}
	}

	/**
	 * Make the per-request options exist and autoload, without changing values.
	 */
	public static function ensure_options() {
		$autoloaded = wp_load_alloptions();
		$defaults   = array(
			RankXAI_Twins::OPTION_SETTINGS   => array(),
			RankXAI_Fill::OPTION             => array( 'features' => array() ),
			RankXAI_Fill::OPTION_FLUSH       => 0,
			RankXAI_Crawlers::OPTION_ENABLED => 0,
		);
		foreach ( $defaults as $name => $default ) {
			if ( array_key_exists( $name, $autoloaded ) ) {
				continue;
			}
			$value = get_option( $name, null );
			if ( null === $value ) {
				add_option( $name, $default, '', true );
			} elseif ( function_exists( 'wp_set_option_autoload' ) ) {
				wp_set_option_autoload( $name, true );
			}
		}
	}
}
