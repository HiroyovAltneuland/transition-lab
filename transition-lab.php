<?php
/**
 * Plugin Name: Transition Lab
 * Description: Configurable gradient reveals, image hover effects and Swup page transitions for WordPress.
 * Plugin URI: https://github.com/HiroyovAltneuland/transition-lab
 * Author: HiroyovAltneuland
 * Version: 0.7.2
 * License: GPL v2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 */
/*
 * Transition Lab is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 2 of the License, or
 * (at your option) any later version.
 *
 * Transition Lab is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Transition Lab. If not, see https://www.gnu.org/licenses/.
 */
defined( 'ABSPATH' ) || exit;
define( 'TRANSITION_LAB_VERSION', get_file_data( __FILE__, array( 'version' => 'Version' ) )['version'] );

require_once __DIR__ . '/includes/config.php';
require_once __DIR__ . '/includes/publish.php';
require_once __DIR__ . '/includes/settings.php';

add_action( 'template_redirect', function () {
    $public = (bool) get_option( 'transition_lab_public', false );
    $preview = current_user_can( 'manage_options' ) && isset( $_GET['transition_lab'] );
    if ( ! $public && ! $preview ) {
        return;
    }
    $mode = $preview ? sanitize_key( wp_unslash( $_GET['transition_lab'] ) ) : 'wipe';
    if ( ! in_array( $mode, array( 'fade', 'lift', 'wipe' ), true ) ) {
        return;
    }
    // Preview pages must not enter a shared page cache.
    if ( $preview && ! defined( 'DONOTCACHEPAGE' ) ) {
        define( 'DONOTCACHEPAGE', true );
    }
    if ( $preview ) {
        nocache_headers();
    }
    add_action( 'wp_enqueue_scripts', function () use ( $mode, $preview ) {
        $base = plugin_dir_url( __FILE__ );
        wp_enqueue_style( 'transition-lab', $base . 'assets/motion.css', array(), TRANSITION_LAB_VERSION );
        wp_enqueue_script( 'transition-lab-swup', $base . 'assets/swup.bundle.js', array(), TRANSITION_LAB_VERSION, true );
        $dependencies = transition_lab_enqueue_config();
        wp_enqueue_script( 'transition-lab', $base . 'assets/motion.js', $dependencies, TRANSITION_LAB_VERSION, true );
        wp_add_inline_script( 'transition-lab', 'window.transitionLabMode = ' . wp_json_encode( $mode ) . '; window.transitionLabPreview = ' . wp_json_encode( $preview ) . '; window.transitionLabAdmin = ' . wp_json_encode( current_user_can( 'manage_options' ) ) . ';', 'before' );
    } );
    add_filter( 'body_class', function ( $classes ) {
        $classes[] = 'tl-enabled';
        return $classes;
    } );
} );
