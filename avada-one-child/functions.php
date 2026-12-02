<?php
/**
 * Avada One Child theme functions.
 *
 * Add your custom PHP below. This file is loaded before the parent theme's
 * functions.php, so parent functions and classes are available from the
 * 'after_setup_theme' hook onwards.
 *
 * @package avada-one-child
 */

// Do not allow directly accessing this file.
if ( ! defined( 'ABSPATH' ) ) {
	exit( 'Direct script access denied.' );
}

/**
 * Enqueue the child theme stylesheet after the parent theme's styles.
 *
 * @return void
 */
function avada_one_child_enqueue_styles() {
	wp_enqueue_style( 'avada-one-child-stylesheet', get_stylesheet_directory_uri() . '/style.css', [], wp_get_theme()->get( 'Version' ) );
}
add_action( 'wp_enqueue_scripts', 'avada_one_child_enqueue_styles', 20 );

/**
 * Load translation overrides placed in the child theme's languages folder.
 *
 * @return void
 */
function avada_one_child_lang_setup() {
	load_child_theme_textdomain( 'avada-one', get_stylesheet_directory() . '/languages' );
}
add_action( 'after_setup_theme', 'avada_one_child_lang_setup' );

// -------------------------------------------------------------
// Begin custom functions.php additons:								|
// -------------------------------------------------------------

// --------------------------------------------------------------
// Yoast Location slugs that replace the original WordPress pages
// --------------------------------------------------------------
function jdf_root_location_slugs() {
	return [ 'houston-shop', 'jardin-de-france-round-top' ];
}

add_action( 'init', function () {
	foreach ( jdf_root_location_slugs() as $slug ) {
		add_rewrite_rule(
			'^' . $slug . '/?$',
			'index.php?post_type=wpseo_locations&name=' . $slug,
			'top'
		);
	}
} );

add_filter( 'post_type_link', function ( $link, $post ) {
	if ( 'wpseo_locations' !== $post->post_type || ! in_array( $post->post_name, jdf_root_location_slugs(), true ) ) {
		return $link;
	}

	$options = get_option( 'wpseo_local', [] );
	$base = ! empty( $options['locations_slug'] ) ? $options['locations_slug'] : 'locations';

	return str_replace( '/' . $base . '/', '/', $link );
}, 10, 2 );
// END Yoast Location functions -----------------------------------


// Remove "This site is optimized with Yoast"
add_filter( 'wpseo_debug_markers', '__return_false' );

// Remove <meta name="generator" content="WordPress 6.4.2" />
remove_action('wp_head', 'wp_generator');

// Add the new expanded viewport meta tag
function modify_viewport_meta_tag() {
	echo '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">';
}
add_action('wp_head', 'modify_viewport_meta_tag', 1);

// Set the browser theme-color
function set_browser_theme_color() {
	echo '<meta name="theme-color" content="#656B5C">';
}
add_action('wp_head', 'set_browser_theme_color', 1);

// Remove rsd link
remove_action('wp_head', 'rsd_link');

// Remove RSS feed links
remove_action('wp_head', 'feed_links', 2);
remove_action('wp_head', 'feed_links_extra', 3);

// Remove <link rel="https://api.w.org/" href="URL"> which is useful for API clients but not needed for JDF
remove_action('wp_head', 'rest_output_link_wp_head');

// Remove the WordPress shortlink for your page/post
remove_action('wp_head', 'wp_shortlink_wp_head', 10, 0);
