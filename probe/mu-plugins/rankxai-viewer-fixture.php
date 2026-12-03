<?php
/**
 * Probe fixture: a shortcode whose output depends on who is signed in, standing in for
 * a members-only block. Never shipped (probe/ is export-ignored).
 *
 * @package RankXAI
 */

add_shortcode(
	'rankxai_viewer',
	function () {
		return is_user_logged_in()
			? 'VIEWER-SIGNED-IN-' . esc_html( wp_get_current_user()->user_login )
			: 'VIEWER-SIGNED-OUT';
	}
);
