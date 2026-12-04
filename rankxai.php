<?php
/**
 * Plugin Name:       RankX AI – AI Shopping & SEO
 * Plugin URI:        https://rankxai.com/docs/integrations/wordpress
 * Description:       See what your products are missing for AI shopping answers, see which AI crawlers read your pages, and connect your store to RankX AI.
 * Version:           0.1.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            RankX AI
 * Author URI:        https://rankxai.com
 * License:           GPL v2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       rankxai
 * WC requires at least: 8.2
 * WC tested up to:   11.3
 * Update URI:        https://github.com/rankxai/rankxai-wp-plugin
 *
 * @package RankXAI
 */

defined( 'ABSPATH' ) || exit;

define( 'RANKXAI_VERSION', '0.1.0' );

/**
 * REST contract version, separate from the plugin version. Bump it only on a
 * breaking change to an existing route.
 */
define( 'RANKXAI_CONTRACT_VERSION', 1 );

define( 'RANKXAI_PLUGIN_FILE', __FILE__ );

require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/class-rankxai-seo-registry.php';
require_once __DIR__ . '/includes/class-rankxai-detect.php';
require_once __DIR__ . '/includes/class-rankxai-woo.php';
require_once __DIR__ . '/includes/class-rankxai-seo.php';
require_once __DIR__ . '/includes/class-rankxai-head.php';
require_once __DIR__ . '/includes/class-rankxai-noindex.php';
require_once __DIR__ . '/includes/class-rankxai-term-seo.php';
require_once __DIR__ . '/includes/class-rankxai-seo-box.php';
require_once __DIR__ . '/includes/class-rankxai-content.php';
require_once __DIR__ . '/includes/class-rankxai-schema.php';
require_once __DIR__ . '/includes/class-rankxai-schema-providers.php';
require_once __DIR__ . '/includes/class-rankxai-schema-set.php';
require_once __DIR__ . '/includes/class-rankxai-schema-output.php';
require_once __DIR__ . '/includes/class-rankxai-fill.php';
require_once __DIR__ . '/includes/class-rankxai-documents.php';
require_once __DIR__ . '/includes/class-rankxai-markdown.php';
require_once __DIR__ . '/includes/class-rankxai-twins.php';
require_once __DIR__ . '/includes/class-rankxai-generate.php';
require_once __DIR__ . '/includes/class-rankxai-redirects.php';
require_once __DIR__ . '/includes/class-rankxai-crawlers.php';
require_once __DIR__ . '/includes/class-rankxai-loopback.php';
require_once __DIR__ . '/includes/class-rankxai-robots.php';
require_once __DIR__ . '/includes/class-rankxai-redirect-requests.php';
require_once __DIR__ . '/includes/class-rankxai-site-health.php';
require_once __DIR__ . '/includes/class-rankxai-scan.php';
require_once __DIR__ . '/includes/class-rankxai-summary.php';
require_once __DIR__ . '/includes/class-rankxai-rest.php';
require_once __DIR__ . '/includes/class-rankxai-app-client.php';
require_once __DIR__ . '/includes/class-rankxai-session-cache.php';
require_once __DIR__ . '/includes/class-rankxai-connection.php';
require_once __DIR__ . '/includes/class-rankxai-connector.php';
require_once __DIR__ . '/includes/class-rankxai-lifecycle.php';
require_once __DIR__ . '/includes/class-rankxai-access-scope.php';

RankXAI_REST::init();
RankXAI_SEO::init();
RankXAI_Head::init();
RankXAI_Noindex::init();
RankXAI_Term_SEO::init();
RankXAI_SEO_Box::init();
RankXAI_Schema::init();
RankXAI_Schema_Output::init();
RankXAI_Fill::init();
RankXAI_Documents::init();
RankXAI_Twins::init();
RankXAI_Redirects::init();
RankXAI_Crawlers::init();
RankXAI_Redirect_Requests::init();
RankXAI_Site_Health::init();
RankXAI_Scan::init();
RankXAI_Connection::init();
RankXAI_Connector::init();
RankXAI_Lifecycle::init();
RankXAI_Access_Scope::init();

// Deactivation disconnects the site and clears scheduled events.
register_activation_hook( __FILE__, array( 'RankXAI_Lifecycle', 'activate' ) );
register_deactivation_hook( __FILE__, array( 'RankXAI_Lifecycle', 'deactivate' ) );

// Store features, once WooCommerce has loaded.
add_action(
	'plugins_loaded',
	function () {
		if ( ! class_exists( 'WooCommerce' ) ) {
			return;
		}
		require_once __DIR__ . '/includes/store/class-rankxai-session.php';
		RankXAI_Session::init();
		// Loaded everywhere so REST and cron product changes also clear the check.
		require_once __DIR__ . '/includes/store/class-rankxai-product-check.php';
		RankXAI_Product_Check::init();
		// Loaded everywhere: a product changes in wp-admin, over REST and in cron.
		require_once __DIR__ . '/includes/store/class-rankxai-product-events.php';
		RankXAI_Product_Events::init();
		if ( is_admin() ) {
			require_once __DIR__ . '/includes/store/class-rankxai-store-admin.php';
			require_once __DIR__ . '/includes/store/class-rankxai-product-panel.php';
			RankXAI_Product_Panel::init();
		}
	}
);

// This plugin's code changes no orders, cart or checkout.
add_action(
	'before_woocommerce_init',
	function () {
		if ( class_exists( '\Automattic\WooCommerce\Utilities\FeaturesUtil' ) ) {
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'custom_order_tables', __FILE__, true );
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'cart_checkout_blocks', __FILE__, true );
		}
	}
);

// <github-build>
// GitHub build only; the WordPress.org build removes this block.
if ( is_readable( __DIR__ . '/includes/class-rankxai-updater.php' ) ) {
	require_once __DIR__ . '/includes/class-rankxai-updater.php';
	RankXAI_Updater::init();
}
// </github-build>

// Admin screens (admin-post.php included) load only in wp-admin.
if ( is_admin() ) {
	require_once __DIR__ . '/includes/class-rankxai-admin.php';
	require_once __DIR__ . '/includes/class-rankxai-ui.php';
	require_once __DIR__ . '/includes/class-rankxai-overview.php';
	require_once __DIR__ . '/includes/class-rankxai-pages.php';
	require_once __DIR__ . '/includes/class-rankxai-crawler-page.php';
	require_once __DIR__ . '/includes/class-rankxai-checks-page.php';
	require_once __DIR__ . '/includes/class-rankxai-view-as-ai.php';
	RankXAI_Admin::init();
	RankXAI_View_As_AI::init();
}
