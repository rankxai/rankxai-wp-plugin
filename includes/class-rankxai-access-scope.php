<?php
/**
 * What RankX AI's Application Password may do on this site.
 *
 * Connecting creates a RankX AI user with its own limited role, and an
 * Application Password for it. For that password, every REST request is also
 * refused unless it is on the list below, and it cannot post unfiltered HTML.
 *
 * @package RankXAI
 */

defined( 'ABSPATH' ) || exit;

/**
 * Limits on the RankX AI Application Password.
 */
class RankXAI_Access_Scope {

	/** The site owner's switch for customer, order, user and comment data. Off by default. */
	const OPTION_PERSONAL_DATA = 'rankxai_share_personal_data';

	/** Post types that hold site structure or design rather than content. */
	const EXCLUDED_POST_TYPES = array( 'wp_template', 'wp_template_part', 'wp_global_styles', 'wp_navigation', 'wp_font_family', 'wp_font_face', 'wp_block', 'nav_menu_item' );

	/** Taxonomies that hold site structure rather than content. */
	const EXCLUDED_TAXONOMIES = array( 'nav_menu', 'wp_theme', 'wp_template_part_area', 'wp_pattern_category' );

	/**
	 * Cached answer for this request.
	 *
	 * @var bool|null
	 */
	private static $ours = null;

	/**
	 * Set while this plugin itself calls another plugin's REST route on the site owner's behalf.
	 *
	 * @var string
	 */
	private static $internal_route = '';

	/**
	 * Hook in.
	 */
	public static function init() {
		add_filter( 'rest_pre_dispatch', array( __CLASS__, 'enforce' ), 10, 3 );
		add_filter( 'map_meta_cap', array( __CLASS__, 'no_unfiltered_html' ), 10, 2 );
		add_filter( 'wp_authenticate_application_password_errors', array( __CLASS__, 'rest_only' ), 10, 3 );
	}

	/**
	 * RankX AI's password works only through the REST API, where the allow list applies, never through XML-RPC.
	 *
	 * @param WP_Error $error Errors so far.
	 * @param WP_User  $user  User.
	 * @param array    $item  The Application Password being used.
	 * @return WP_Error
	 */
	public static function rest_only( $error, $user, $item ) {
		if ( defined( 'XMLRPC_REQUEST' ) && XMLRPC_REQUEST && is_array( $item ) && isset( $item['app_id'] ) && RankXAI_Connection::APP_ID === $item['app_id'] ) {
			$error->add( 'rankxai_rest_only', __( 'RankX AI’s Application Password only works through the REST API.', 'rankxai' ) );
		}
		return $error;
	}

	/**
	 * Whether the site owner lets RankX AI read customer, order, user and comment data.
	 *
	 * @return bool
	 */
	public static function personal_data_allowed() {
		return (bool) get_option( self::OPTION_PERSONAL_DATA );
	}

	/**
	 * RankX AI's password never has `unfiltered_html`, so what it writes is filtered like a non-administrator's.
	 *
	 * @param string[] $caps Primitive capabilities.
	 * @param string   $cap  Capability being checked.
	 * @return string[]
	 */
	public static function no_unfiltered_html( $caps, $cap ) {
		if ( 'unfiltered_html' === $cap && self::is_connection_request() ) {
			$caps[] = 'do_not_allow';
		}
		return $caps;
	}

	/**
	 * Refuse a request that RankX AI's password is not allowed to make.
	 *
	 * @param mixed           $result  Response so far, normally null.
	 * @param WP_REST_Server  $server  Server.
	 * @param WP_REST_Request $request Request.
	 * @return mixed
	 */
	public static function enforce( $result, $server, $request ) {
		if ( null !== $result || ! self::is_connection_request() ) {
			return $result;
		}
		// This plugin's own call to one named route, made from inside a request the allow list already let through.
		if ( '' !== self::$internal_route && strtolower( '/' . trim( (string) $request->get_route(), '/' ) ) === self::$internal_route ) {
			return $result;
		}
		$reason = self::refusal( $request->get_method(), $request->get_route(), $request );
		if ( '' === $reason ) {
			return $result;
		}
		return new WP_Error( 'rankxai_not_allowed', $reason, array( 'status' => 403 ) );
	}

	/**
	 * Why a request is refused, or '' when it is allowed.
	 *
	 * @param string          $method  HTTP method.
	 * @param string          $route   REST route.
	 * @param WP_REST_Request $request Request.
	 * @return string
	 */
	public static function refusal( $method, $route, $request ) {
		$method = strtoupper( (string) $method );
		$route  = strtolower( '/' . trim( (string) $route, '/' ) );
		$read   = in_array( $method, array( 'GET', 'HEAD', 'OPTIONS' ), true );

		if ( false !== strpos( $route, 'application-passwords' ) ) {
			return __( 'RankX AI cannot read or create Application Passwords.', 'rankxai' );
		}
		if ( self::is_personal( $method, $route, $request ) && ! self::personal_data_allowed() ) {
			return __( 'Customer, order, user and comment data is off for RankX AI on this site. The site owner can allow it in RankX AI › Settings.', 'rankxai' );
		}
		if ( 'DELETE' === $method && rest_sanitize_boolean( $request->get_param( 'force' ) ) ) {
			return __( 'RankX AI only moves things to the trash; it cannot delete them permanently.', 'rankxai' );
		}
		if ( ! $read && preg_match( '#^/wp/v2/[a-z0-9_-]+(/\d+)?$#', $route ) && $request->has_param( 'template' ) && '' !== (string) $request->get_param( 'template' ) ) {
			return __( 'RankX AI cannot change a page\'s template; that is part of the site\'s design.', 'rankxai' );
		}
		if ( ! $read ) {
			$meta = self::refused_meta_keys( $request );
			if ( $meta ) {
				return sprintf(
					/* translators: %s: comma-separated meta keys. */
					__( 'RankX AI can only write SEO titles, descriptions and focus keywords as post meta; it cannot write %s. Robots, canonical and redirect settings are not available to it.', 'rankxai' ),
					implode( ', ', $meta )
				);
			}
		}
		if ( ! $read && self::touches_site_page( $method, $route, $request ) ) {
			return __( 'This page is one the site depends on (the front page, posts page, privacy policy or a store page). RankX AI can edit its text but cannot trash it, unpublish it or change its address or parent.', 'rankxai' );
		}
		if ( self::allowed( $route, $read ) ) {
			return '';
		}
		return __( 'RankX AI’s connection is not allowed to use this part of the site.', 'rankxai' );
	}

	/**
	 * Whether a request reads personal data: orders, refunds, customers, the user list, product reviews, or comments in full.
	 *
	 * @param string          $method  HTTP method.
	 * @param string          $route   Normalised route.
	 * @param WP_REST_Request $request Request.
	 * @return bool
	 */
	private static function is_personal( $method, $route, $request ) {
		if ( preg_match( '#^/wc/v\d+/(orders|refunds|customers|products/reviews)(/|$)#', $route ) ) {
			return true;
		}
		if ( preg_match( '#^/wp/v2/users(/(?!me$)[^/]+)?$#', $route ) ) {
			return true;
		}
		return (bool) preg_match( '#^/wp/v2/comments(/|$)#', $route ) && 'edit' === $request->get_param( 'context' );
	}

	/**
	 * The allow list.
	 *
	 * @param string $route Normalised route.
	 * @param bool   $read  Whether the method only reads.
	 * @return bool
	 */
	private static function allowed( $route, $read ) {
		// This plugin's own routes check their own capabilities.
		if ( preg_match( '#^/rankxai/v1(/|$)#', $route ) ) {
			return true;
		}
		// The Redirection plugin's API: reading only. Redirects are changed by the site's administrator, in wp-admin.
		if ( preg_match( '#^/redirection/v1/(redirect|group)$#', $route ) && $read ) {
			return true;
		}
		if ( $read && self::readable( $route ) ) {
			return true;
		}
		if ( self::content_route( $route ) ) {
			return true;
		}
		// Shipping classes and global attributes are store configuration, and reviews are people's words: read only.
		if ( preg_match( '#^/wc/v\d+/products/(shipping_classes|attributes|reviews)(/|$)#', $route ) ) {
			return $read;
		}
		if ( preg_match( '#^/wc/v\d+/products(/|$)#', $route ) && ! preg_match( '#/batch$#', $route ) ) {
			return true;
		}
		return false;
	}

	/**
	 * Read-only routes: discovery, site structure and store settings.
	 *
	 * @param string $route Normalised route.
	 * @return bool
	 */
	private static function readable( $route ) {
		$patterns = array(
			'#^/$#',
			'#^/(wp/v2|wc/v\d+|rankxai/v1|redirection/v1|wp-abilities/v1)$#',
			'#^/wp/v2/(types|taxonomies|statuses|search|comments|users|users/me)(/|$)#',
			'#^/wc/v\d+/(system_status|settings|orders|refunds|customers)(/|$)#',
			'#^/wp-abilities/v1/abilities$#',
		);
		foreach ( $patterns as $pattern ) {
			if ( preg_match( $pattern, $route ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether a route belongs to a public post type or taxonomy, for content rather than site structure.
	 *
	 * @param string $route Normalised route.
	 * @return bool
	 */
	private static function content_route( $route ) {
		if ( ! preg_match( '#^/wp/v2/([a-z0-9_-]+)(?:/\d+(?:/(?:revisions|autosaves)(?:/\d+)?)?)?$#', $route, $m ) ) {
			return false;
		}
		$bases = array();
		foreach ( get_post_types( array( 'show_in_rest' => true ), 'objects' ) as $type ) {
			if ( self::content_post_type( $type->name ) ) {
				$bases[] = $type->rest_base ? $type->rest_base : $type->name;
			}
		}
		foreach ( get_taxonomies( array( 'show_in_rest' => true ), 'objects' ) as $taxonomy ) {
			if ( is_taxonomy_viewable( $taxonomy ) && ! in_array( $taxonomy->name, self::EXCLUDED_TAXONOMIES, true ) ) {
				$bases[] = $taxonomy->rest_base ? $taxonomy->rest_base : $taxonomy->name;
			}
		}
		return in_array( $m[1], array_map( 'strtolower', $bases ), true );
	}

	/**
	 * Whether a post type holds content: on the allowed list, public, and not site structure or design.
	 *
	 * @param string $type Post type.
	 * @return bool
	 */
	public static function content_post_type( $type ) {
		/**
		 * The post types RankX AI's connection may write: posts, pages, products and media by default.
		 * A theme or page builder may register its headers or layouts as public post types, so the list is
		 * explicit; a site owner can add a type of their own here.
		 *
		 * @param string[] $types Post type names.
		 */
		$allowed = (array) apply_filters( 'rankxai_content_post_types', array( 'post', 'page', 'product', 'attachment' ) );
		return post_type_exists( $type ) && is_post_type_viewable( $type ) && in_array( $type, $allowed, true ) && ! in_array( $type, self::EXCLUDED_POST_TYPES, true );
	}

	/**
	 * Call one REST route on the site from inside this plugin, past the allow list for that route only.
	 *
	 * @param WP_REST_Request $request Request to run.
	 * @return WP_REST_Response
	 */
	public static function internal_request( $request ) {
		self::$internal_route = strtolower( '/' . trim( (string) $request->get_route(), '/' ) );
		try {
			return rest_do_request( $request );
		} finally {
			self::$internal_route = '';
		}
	}

	/**
	 * The post meta keys the connection may write: the SEO plugins' titles, descriptions, social text and focus keywords.
	 *
	 * Never robots, canonical or redirect keys, and never this plugin's own keys, which have their own routes and checks.
	 *
	 * @return string[]
	 */
	public static function writable_meta_keys() {
		$keys = array( '_yoast_wpseo_focuskw', 'rank_math_focus_keyword', '_seopress_analysis_target_kw' );
		foreach ( RankXAI_SEO_Registry::storage() as $fields ) {
			foreach ( array( 'title', 'description', 'og_title', 'og_description', 'twitter_title', 'twitter_description' ) as $field ) {
				if ( isset( $fields[ $field ] ) ) {
					$keys[] = $fields[ $field ];
				}
			}
		}
		return array_values( array_unique( $keys ) );
	}

	/**
	 * Meta keys in a write that the connection may not set: `meta` on WordPress routes, `meta_data` on WooCommerce's.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return string[]
	 */
	private static function refused_meta_keys( $request ) {
		$keys = array();
		$meta = $request->get_param( 'meta' );
		if ( is_array( $meta ) ) {
			$keys = array_merge( $keys, array_map( 'strval', array_keys( $meta ) ) );
		} elseif ( null !== $meta && '' !== $meta ) {
			$keys[] = 'meta';
		}
		$rows = $request->get_param( 'meta_data' );
		if ( is_array( $rows ) ) {
			foreach ( $rows as $row ) {
				$keys[] = is_array( $row ) && isset( $row['key'] ) && is_scalar( $row['key'] ) ? (string) $row['key'] : 'meta_data';
			}
		} elseif ( null !== $rows && '' !== $rows ) {
			$keys[] = 'meta_data';
		}
		return array_values( array_unique( array_diff( $keys, self::writable_meta_keys() ) ) );
	}

	/**
	 * Pages the site depends on: the front page, posts page, privacy policy and WooCommerce's store pages.
	 *
	 * @return int[]
	 */
	public static function site_page_ids() {
		$ids = array( (int) get_option( 'page_on_front' ), (int) get_option( 'page_for_posts' ), (int) get_option( 'wp_page_for_privacy_policy' ) );
		if ( function_exists( 'wc_get_page_id' ) ) {
			foreach ( array( 'shop', 'cart', 'checkout', 'myaccount', 'terms' ) as $page ) {
				$ids[] = (int) wc_get_page_id( $page );
			}
		}
		return array_values(
			array_filter(
				array_unique( $ids ),
				static function ( $id ) {
					return $id > 0;
				}
			)
		);
	}

	/**
	 * Whether a write would trash one of the site's own pages or change its status, address, parent, password or template.
	 *
	 * @param string          $method  HTTP method.
	 * @param string          $route   Normalised route.
	 * @param WP_REST_Request $request Request.
	 * @return bool
	 */
	private static function touches_site_page( $method, $route, $request ) {
		if ( ! preg_match( '#^/wp/v2/pages/(\d+)$#', $route, $m ) || ! in_array( (int) $m[1], self::site_page_ids(), true ) ) {
			return false;
		}
		if ( 'DELETE' === $method ) {
			return true;
		}
		$post = get_post( (int) $m[1] );
		foreach ( array( 'status', 'slug', 'parent', 'password', 'template' ) as $key ) {
			if ( ! $request->has_param( $key ) ) {
				continue;
			}
			$value   = $request->get_param( $key );
			$current = array(
				'status'   => $post ? $post->post_status : '',
				'slug'     => $post ? $post->post_name : '',
				'parent'   => $post ? (int) $post->post_parent : 0,
				'password' => $post ? $post->post_password : '',
				'template' => $post ? (string) get_page_template_slug( $post ) : '',
			);
			$same    = 'parent' === $key ? (int) $value === $current[ $key ] : (string) $value === (string) $current[ $key ];
			if ( ! $same ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether this request comes from RankX AI's connection: its Application Password, or its user signed in any other way.
	 *
	 * @return bool
	 */
	public static function is_connection_request() {
		return self::is_rankxai_password() || RankXAI_Connector::is_connector( get_current_user_id() );
	}

	/**
	 * Whether this request is signed in with RankX AI's Application Password.
	 *
	 * @return bool
	 */
	public static function is_rankxai_password() {
		if ( null !== self::$ours ) {
			return self::$ours;
		}
		if ( ! function_exists( 'rest_get_authenticated_app_password' ) ) {
			return false;
		}
		$uuid = rest_get_authenticated_app_password();
		if ( ! $uuid ) {
			return false;
		}
		$item       = WP_Application_Passwords::get_user_application_password( get_current_user_id(), $uuid );
		self::$ours = is_array( $item ) && isset( $item['app_id'] ) && RankXAI_Connection::APP_ID === $item['app_id'];
		return self::$ours;
	}
}
