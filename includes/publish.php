<?php
defined( 'ABSPATH' ) || exit;

/** Immutable files keep old cached HTML functional. Only advance after both writes succeed. */
function transition_lab_publish( $settings ) {
    $assets = transition_lab_compile( $settings );
    $revision = substr( hash( 'sha256', $assets['css'] . $assets['js'] ), 0, 20 );
    $uploads = wp_upload_dir( null, false );
    if ( ! empty( $uploads['error'] ) ) {
        return new WP_Error( 'publish', 'アップロード先を利用できないため反映できませんでした。前の設定を維持しています。' );
    }
    $directory = trailingslashit( $uploads['basedir'] ) . 'transition-lab';
    if ( ! wp_mkdir_p( $directory ) || ! is_writable( $directory ) ) {
        return new WP_Error( 'publish', 'uploads/transition-lab に書き込めません。前の設定を維持しています。' );
    }
    foreach ( $assets as $extension => $content ) {
        $destination = $directory . '/config-' . $revision . '.' . $extension;
        if ( ! is_file( $destination ) || file_get_contents( $destination ) !== $content ) {
            $temporary = @tempnam( $directory, '.tl-' );
            if ( false === $temporary ) {
                return new WP_Error( 'publish', '一時ファイルを作成できません。前の設定を維持しています。' );
            }
            $written = @file_put_contents( $temporary, $content, LOCK_EX );
            if ( false === $written || $written !== strlen( $content ) || ! @rename( $temporary, $destination ) ) {
                if ( is_file( $temporary ) ) {
                    unlink( $temporary );
                }
                return new WP_Error( 'publish', '設定ファイルを生成できません。前の設定を維持しています。' );
            }
        }
        if ( ! @chmod( $destination, 0644 ) ) {
            return new WP_Error( 'publish', '生成ファイルの読み取り権限を設定できません。前の設定を維持しています。' );
        }
    }
    return $revision;
}

function transition_lab_enqueue_config() {
    $saved = get_option( 'transition_lab_design', array() );
    $revision = isset( $saved['revision'] ) ? $saved['revision'] : '';
    $uploads = wp_upload_dir( null, false );
    if ( is_string( $revision ) && preg_match( '/^[a-f0-9]{20}$/D', $revision ) && empty( $uploads['error'] ) ) {
        $relative = '/transition-lab/config-' . $revision;
        if ( is_file( $uploads['basedir'] . $relative . '.css' ) && is_file( $uploads['basedir'] . $relative . '.js' ) ) {
            wp_enqueue_style( 'transition-lab-config', $uploads['baseurl'] . $relative . '.css', array( 'transition-lab' ), $revision );
            wp_enqueue_script( 'transition-lab-config', $uploads['baseurl'] . $relative . '.js', array(), $revision, true );
            return array( 'transition-lab-swup', 'transition-lab-config' );
        }
    }
    // Initial installation, or missing generated files after a server migration.
    $compiled = transition_lab_compile( transition_lab_saved_settings( $saved ) );
    wp_add_inline_style( 'transition-lab', $compiled['css'] );
    wp_add_inline_script( 'transition-lab-swup', $compiled['js'], 'before' );
    return array( 'transition-lab-swup' );
}
